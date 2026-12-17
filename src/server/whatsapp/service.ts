import crypto from "node:crypto";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import {
  backgroundJobs,
  librarySettings,
  memberships,
  notificationJobs,
  notificationPreferences,
  students,
  whatsappAccounts,
  whatsappAuditLogs,
  whatsappConsents,
  whatsappMessageEvents,
  whatsappMessages,
  whatsappProviderAccounts,
  whatsappTemplates,
} from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { normalizePhoneE164 } from "@/lib/phone";
import { AppError } from "@/lib/api-response";
import {
  classifyWhatsappMessage,
  type WhatsappMessageCategory,
} from "./classification";
import {
  getWhatsappProviderAdapter,
  type WhatsappProviderType,
} from "./providers";
import {
  ensureTenantWhatsappWallet,
  preflightWhatsappSendCheck,
  processDeliveryBillingUpdate,
} from "./wallet";

export async function connectWhatsappAccount(params: {
  organizationId: string;
  branchId?: string | null;
  mode: "PLATFORM_MANAGED" | "BYO_WABA";
  providerType?: WhatsappProviderType;
  wabaId?: string;
  phoneNumberId: string;
  displayPhone: string;
  verifiedName?: string;
  accessToken?: string;
  actorId?: string;
}) {
  const accessTokenEnc = params.accessToken
    ? encryptSecret(params.accessToken, params.organizationId)
    : null;
  const providerType = params.providerType ?? "META_CLOUD";

  return withTenant(params.organizationId, async (tx) => {
    const { entitlement } = await ensureTenantWhatsappWallet(tx, params.organizationId);

    const existingAccounts = await tx
      .select()
      .from(whatsappAccounts)
      .where(
        and(
          eq(whatsappAccounts.organizationId, params.organizationId),
          eq(whatsappAccounts.status, "ACTIVE")
        )
      );

    const alreadySamePhone = existingAccounts.some(
      (a) => a.phoneNumberId === params.phoneNumberId
    );
    if (!alreadySamePhone && existingAccounts.length >= entitlement.maxConnectedNumbers) {
      throw new AppError(
        "QUOTA_EXCEEDED",
        `Connected WhatsApp numbers limit reached (${entitlement.maxConnectedNumbers} allowed by your plan).`,
        403
      );
    }

    if (params.branchId) {
      const distinctBranches = new Set(
        existingAccounts.map((a) => a.branchId).filter((b): b is string => Boolean(b))
      );
      if (
        !distinctBranches.has(params.branchId) &&
        distinctBranches.size >= entitlement.maxBranchesUsingWa
      ) {
        throw new AppError(
          "QUOTA_EXCEEDED",
          `WhatsApp branches limit reached (${entitlement.maxBranchesUsingWa} branches allowed by your plan).`,
          403
        );
      }
    }

    const [defaultProvider] = await tx
      .select()
      .from(whatsappProviderAccounts)
      .where(eq(whatsappProviderAccounts.providerType, providerType))
      .orderBy(desc(whatsappProviderAccounts.isDefault))
      .limit(1);

    const [account] = await tx
      .insert(whatsappAccounts)
      .values({
        organizationId: params.organizationId,
        branchId: params.branchId ?? null,
        mode: params.mode,
        providerType,
        providerAccountId: defaultProvider?.id ?? null,
        wabaId: params.wabaId ?? null,
        phoneNumberId: params.phoneNumberId,
        displayPhone: params.displayPhone,
        verifiedName: params.verifiedName ?? null,
        accessTokenEnc,
        onboardingStatus: "CONNECTED",
        platformBillingEligible:
          params.mode === "PLATFORM_MANAGED" &&
          Boolean(defaultProvider?.creditLineId || defaultProvider?.status === "ACTIVE"),
        connectedAt: new Date(),
        status: "ACTIVE",
      })
      .onConflictDoUpdate({
        target: [whatsappAccounts.organizationId, whatsappAccounts.phoneNumberId],
        set: {
          branchId: params.branchId ?? null,
          mode: params.mode,
          providerType,
          wabaId: params.wabaId ?? null,
          displayPhone: params.displayPhone,
          ...(params.verifiedName ? { verifiedName: params.verifiedName } : {}),
          ...(accessTokenEnc ? { accessTokenEnc } : {}),
          onboardingStatus: "CONNECTED",
          connectedAt: new Date(),
          status: "ACTIVE",
        },
      })
      .returning({
        id: whatsappAccounts.id,
        branchId: whatsappAccounts.branchId,
        mode: whatsappAccounts.mode,
        providerType: whatsappAccounts.providerType,
        wabaId: whatsappAccounts.wabaId,
        phoneNumberId: whatsappAccounts.phoneNumberId,
        displayPhone: whatsappAccounts.displayPhone,
        verifiedName: whatsappAccounts.verifiedName,
        platformBillingEligible: whatsappAccounts.platformBillingEligible,
        status: whatsappAccounts.status,
      });

    await tx.insert(whatsappAuditLogs).values({
      organizationId: params.organizationId,
      actorType: "TENANT_USER",
      actorId: params.actorId ?? null,
      action: "whatsapp.account.connected",
      entityType: "whatsapp_account",
      entityId: account.id,
      details: {
        mode: account.mode,
        providerType: account.providerType,
        phoneNumberId: account.phoneNumberId,
        wabaId: account.wabaId,
      },
    });

    return account;
  });
}

async function resolveProviderTransportCredentials(
  tx: Parameters<Parameters<typeof withTenant>[1]>[0],
  providerType: WhatsappProviderType,
  organizationId: string,
  accountTokenEnc: string | null
) {
  if (accountTokenEnc) {
    return { accessToken: decryptSecret(accountTokenEnc, organizationId) };
  }
  const [providerAcct] = await tx
    .select()
    .from(whatsappProviderAccounts)
    .where(
      and(
        eq(whatsappProviderAccounts.providerType, providerType),
        eq(whatsappProviderAccounts.status, "ACTIVE")
      )
    )
    .orderBy(desc(whatsappProviderAccounts.isDefault))
    .limit(1);

  if (providerAcct?.credentialsEnc) {
    const raw = decryptSecret(providerAcct.credentialsEnc, "platform-whatsapp-provider");
    try {
      return JSON.parse(raw) as { accessToken?: string; apiKey?: string; baseUrl?: string };
    } catch {
      return { accessToken: raw };
    }
  }
  return undefined;
}

export async function queueAndSendWhatsappMessage(params: {
  organizationId: string;
  branchId: string;
  studentId: string;
  templateKey: string;
  category?: WhatsappMessageCategory;
  language?: "en" | "hi";
  idempotencyKey: string;
  variables?: string[];
  previewText?: string;
  enqueueOnly?: boolean;
  fetchImpl?: typeof fetch;
}) {
  return withTenant(params.organizationId, async (tx) => {
    const [student] = await tx
      .select()
      .from(students)
      .where(and(eq(students.id, params.studentId), eq(students.organizationId, params.organizationId)))
      .limit(1);
    if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);

    const recipient = student.whatsappE164 || student.mobileE164;

    const [tpl] = await tx
      .select()
      .from(whatsappTemplates)
      .where(
        and(
          eq(whatsappTemplates.organizationId, params.organizationId),
          eq(whatsappTemplates.templateKey, params.templateKey)
        )
      )
      .limit(1);

    const resolvedCategory = classifyWhatsappMessage({
      templateKey: params.templateKey,
      templateCategory: tpl?.category,
      explicitCategory: params.category ?? null,
      previewText: params.previewText ?? tpl?.bodyPreview,
    });

    const check = await preflightWhatsappSendCheck(tx, {
      organizationId: params.organizationId,
      branchId: params.branchId,
      studentId: params.studentId,
      templateKey: params.templateKey,
      explicitCategory: resolvedCategory,
      previewText: params.previewText ?? tpl?.bodyPreview,
      recipientE164: recipient,
    });

    if (!check.allowed || !check.account) {
      const skipStatus =
        check.blockCode === "CONSENT_OR_OPTOUT" ? "SKIPPED_OPTOUT" : "SKIPPED_QUOTA";
      const [skipped] = await tx
        .insert(notificationJobs)
        .values({
          organizationId: params.organizationId,
          branchId: params.branchId,
          studentId: params.studentId,
          jobType: params.templateKey,
          idempotencyKey: params.idempotencyKey,
          payload: {
            category: check.category,
            blockCode: check.blockCode,
            variables: params.variables ?? [],
          },
          scheduledFor: new Date(),
          status: skipStatus,
          lastError: check.blockReason,
        })
        .onConflictDoNothing()
        .returning();

      return {
        dispatched: false,
        queued: false,
        reason: check.blockCode || "BLOCKED",
        messageText: check.blockReason,
        job: skipped ?? null,
      };
    }

    // Prevent duplicate message execution via unique (organization_id, idempotency_key)
    const insertedJob = await tx
      .insert(notificationJobs)
      .values({
        organizationId: params.organizationId,
        branchId: params.branchId,
        studentId: params.studentId,
        jobType: params.templateKey,
        idempotencyKey: params.idempotencyKey,
        payload: { category: check.category, variables: params.variables ?? [] },
        scheduledFor: new Date(),
        status: params.enqueueOnly ? "QUEUED" : "PROCESSING",
      })
      .onConflictDoNothing()
      .returning();

    if (insertedJob.length === 0) {
      return { dispatched: false, deduplicated: true };
    }
    const job = insertedJob[0];

    const [pref] = await tx
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.organizationId, params.organizationId),
          eq(notificationPreferences.studentId, params.studentId)
        )
      )
      .limit(1);

    const lang = params.language ?? (pref?.preferredLanguage === "hi" ? "hi" : "en");
    const metaTemplateName = tpl?.metaTemplateName || `${params.templateKey.toLowerCase()}_${lang}`;

    if (params.enqueueOnly) {
      const [queuedMsg] = await tx
        .insert(whatsappMessages)
        .values({
          organizationId: params.organizationId,
          branchId: params.branchId,
          studentId: params.studentId,
          notificationJobId: job.id,
          whatsappAccountId: check.account.id,
          templateKey: params.templateKey,
          messageCategory: check.category,
          providerType: check.account.providerType,
          recipientCountry: check.recipientCountry,
          language: lang,
          recipientE164: recipient,
          deliveryStatus: "QUEUED",
          billingStatus: "UNBILLED",
          idempotencyKey: params.idempotencyKey,
        })
        .returning();

      await tx
        .insert(backgroundJobs)
        .values({
          queueName: "whatsapp_send_dispatch",
          organizationId: params.organizationId,
          idempotencyKey: `bg_wa:${queuedMsg.id}`,
          payload: {
            notificationJobId: job.id,
            whatsappMessageId: queuedMsg.id,
            variables: params.variables ?? [],
          },
          maxAttempts: 4,
        })
        .onConflictDoNothing();

      return { dispatched: false, queued: true, message: queuedMsg };
    }

    const adapter = getWhatsappProviderAdapter(check.account.providerType);
    const transportConfig = await resolveProviderTransportCredentials(
      tx,
      check.account.providerType,
      params.organizationId,
      check.account.mode === "BYO_WABA" ? check.account.accessTokenEnc : null
    );

    const sendRes = await adapter.sendTemplateMessage(
      {
        phoneNumberId: check.account.phoneNumberId,
        wabaId: check.account.wabaId,
        accessToken: transportConfig?.accessToken ?? null,
        recipientE164: recipient,
        metaTemplateName,
        language: lang,
        category: check.category,
        variables: params.variables,
        idempotencyKey: params.idempotencyKey,
      },
      transportConfig,
      params.fetchImpl
    );

    const deliveryStatus = sendRes.accepted ? "SUBMITTED" : "FAILED";
    const [msgRow] = await tx
      .insert(whatsappMessages)
      .values({
        organizationId: params.organizationId,
        branchId: params.branchId,
        studentId: params.studentId,
        notificationJobId: job.id,
        whatsappAccountId: check.account.id,
        templateKey: params.templateKey,
        messageCategory: check.category,
        providerType: check.account.providerType,
        recipientCountry: check.recipientCountry,
        language: lang,
        recipientE164: recipient,
        metaMessageId: sendRes.providerMessageId,
        deliveryStatus,
        billingStatus: deliveryStatus === "FAILED" ? "WAIVED_FAILED" : "UNBILLED",
        idempotencyKey: params.idempotencyKey,
        errorCode: sendRes.errorCode ?? null,
        errorMessage: sendRes.errorMessage ?? null,
        sentAt: sendRes.accepted ? new Date() : null,
      })
      .returning();

    await tx
      .update(notificationJobs)
      .set({
        status: sendRes.accepted ? "DISPATCHED" : "DEAD_LETTER",
        attempts: 1,
        lastError: sendRes.errorMessage ?? null,
      })
      .where(eq(notificationJobs.id, job.id));

    return {
      dispatched: sendRes.accepted,
      configured: sendRes.configured,
      message: msgRow,
      errorMessage: sendRes.errorMessage ?? null,
    };
  });
}

/**
 * Processes a queued WhatsApp send job inside the durable worker (retries + exponential backoff).
 */
export async function dispatchQueuedWhatsappJob(
  whatsappMessageId: string,
  variables: string[] = [],
  fetchImpl: typeof fetch = fetch
) {
  const db = getAdminDb();
  const [msg] = await db
    .select()
    .from(whatsappMessages)
    .where(eq(whatsappMessages.id, whatsappMessageId))
    .limit(1);
  if (!msg || msg.deliveryStatus !== "QUEUED") return { skipped: true };

  return withTenant(msg.organizationId, async (tx) => {
    const [account] = msg.whatsappAccountId
      ? await tx
          .select()
          .from(whatsappAccounts)
          .where(eq(whatsappAccounts.id, msg.whatsappAccountId))
          .limit(1)
      : await tx
          .select()
          .from(whatsappAccounts)
          .where(
            and(
              eq(whatsappAccounts.organizationId, msg.organizationId),
              eq(whatsappAccounts.status, "ACTIVE")
            )
          )
          .limit(1);

    if (!account) {
      await tx
        .update(whatsappMessages)
        .set({
          deliveryStatus: "FAILED",
          billingStatus: "WAIVED_FAILED",
          errorCode: "WABA_NOT_CONNECTED",
          errorMessage: "No active tenant WhatsApp account",
        })
        .where(eq(whatsappMessages.id, msg.id));
      return { dispatched: false };
    }

    const providerType = (account.providerType || "META_CLOUD") as WhatsappProviderType;
    const adapter = getWhatsappProviderAdapter(providerType);
    const transportConfig = await resolveProviderTransportCredentials(
      tx,
      providerType,
      msg.organizationId,
      account.mode === "BYO_WABA" ? account.accessTokenEnc : null
    );

    const res = await adapter.sendTemplateMessage(
      {
        phoneNumberId: account.phoneNumberId,
        wabaId: account.wabaId,
        accessToken: transportConfig?.accessToken ?? null,
        recipientE164: msg.recipientE164,
        metaTemplateName: `${msg.templateKey.toLowerCase()}_${msg.language}`,
        language: msg.language === "hi" ? "hi" : "en",
        category: msg.messageCategory as WhatsappMessageCategory,
        variables,
        idempotencyKey: msg.idempotencyKey || msg.id,
      },
      transportConfig,
      fetchImpl
    );

    await tx
      .update(whatsappMessages)
      .set({
        deliveryStatus: res.accepted ? "SUBMITTED" : "FAILED",
        metaMessageId: res.providerMessageId,
        billingStatus: res.accepted ? "UNBILLED" : "WAIVED_FAILED",
        errorCode: res.errorCode ?? null,
        errorMessage: res.errorMessage ?? null,
        sentAt: res.accepted ? new Date() : null,
      })
      .where(eq(whatsappMessages.id, msg.id));

    if (!res.accepted && res.configured) {
      // Throw only on configured transient HTTP failures so durable worker retries with backoff
      throw new Error(res.errorMessage || "WhatsApp provider send failed");
    }

    return { dispatched: res.accepted };
  });
}

export function verifyMetaWebhookSignature(rawBody: string, headerSig: string, appSecret: string): boolean {
  const adapter = getWhatsappProviderAdapter("META_CLOUD");
  return adapter.verifyWebhookSignature(rawBody, headerSig, appSecret);
}

/**
 * Idempotently records & processes provider webhook delivery events, billing settlements, and STOP opt-outs.
 */
export async function processWhatsappWebhookEvents(params: {
  providerType: WhatsappProviderType;
  rawBody: string;
  headerSignature: string;
  overrideSecret?: string;
}) {
  const env = getEnv();
  const adapter = getWhatsappProviderAdapter(params.providerType);
  const db = getAdminDb();
  let secret =
    params.overrideSecret ??
    (params.providerType === "APPROVED_BSP" ? env.BSP_WEBHOOK_SECRET : env.META_WA_APP_SECRET);

  if (!secret && params.overrideSecret === undefined) {
    const [providerAcct] = await db
      .select({ webhookSecretEnc: whatsappProviderAccounts.webhookSecretEnc })
      .from(whatsappProviderAccounts)
      .where(
        and(
          eq(whatsappProviderAccounts.providerType, params.providerType),
          eq(whatsappProviderAccounts.status, "ACTIVE")
        )
      )
      .orderBy(desc(whatsappProviderAccounts.isDefault))
      .limit(1);
    if (providerAcct?.webhookSecretEnc) {
      secret = decryptSecret(providerAcct.webhookSecretEnc, "platform-whatsapp-provider");
    }
  }

  let signatureValid = false;
  if (secret) {
    signatureValid = adapter.verifyWebhookSignature(params.rawBody, params.headerSignature, secret);
  } else if (params.overrideSecret !== undefined && env.NODE_ENV === "test") {
    signatureValid = true;
  }

  const parsedJson = JSON.parse(params.rawBody) as Record<string, unknown>;
  const { statuses, inboundMessages } = adapter.parseWebhookPayload(parsedJson);

  if (!signatureValid) {
    await db
      .insert(whatsappMessageEvents)
      .values({
        providerType: params.providerType,
        providerEventId: `invalid_sig:${crypto.createHash("sha256").update(params.rawBody).digest("hex")}`,
        eventStatus: "INVALID_SIGNATURE",
        signatureValid: false,
        rawPayload: parsedJson,
        processingError: secret ? "Invalid webhook HMAC signature" : "Webhook secret not configured",
      })
      .onConflictDoNothing();
    throw new AppError("UNAUTHORIZED", "Invalid WhatsApp webhook signature", 401);
  }

  let updatedStatuses = 0;
  let billedCount = 0;
  let deduplicatedEvents = 0;
  let optOutsProcessed = 0;

  for (const st of statuses) {
    // Idempotency / replay guard via unique (provider_type, provider_event_id)
    const insertedEvt = await db
      .insert(whatsappMessageEvents)
      .values({
        providerType: params.providerType,
        providerEventId: st.providerEventId,
        metaMessageId: st.metaMessageId,
        eventStatus: st.status,
        eventTimestamp: st.timestamp,
        signatureValid: true,
        rawPayload: parsedJson,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedEvt.length === 0) {
      deduplicatedEvents += 1;
      continue;
    }

    const evtRow = insertedEvt[0];
    const [msgTarget] = await db
      .select({ organizationId: whatsappMessages.organizationId })
      .from(whatsappMessages)
      .where(eq(whatsappMessages.metaMessageId, st.metaMessageId))
      .limit(1);

    const settleRes = msgTarget
      ? await withTenant(msgTarget.organizationId, (tx) =>
          processDeliveryBillingUpdate(tx, {
            metaMessageId: st.metaMessageId,
            status: st.status,
            eventTimestamp: st.timestamp,
            errorCode: st.errorCode,
            errorMessage: st.errorMessage,
            providerBillable: st.billable,
            pricingCategory: st.pricingCategory,
          })
        )
      : { found: false, billed: false };

    if (settleRes.found) updatedStatuses += 1;
    if (settleRes.billed) billedCount += 1;

    await db
      .update(whatsappMessageEvents)
      .set({ processedAt: new Date() })
      .where(eq(whatsappMessageEvents.id, evtRow.id));
  }

  for (const msg of inboundMessages) {
    if (!msg.isOptOut) continue;
    try {
      const e164 = normalizePhoneE164(`+${msg.fromMobileRaw.replace(/^\+/, "")}`);
      const matchedStudents = await db
        .select({ id: students.id, organizationId: students.organizationId })
        .from(students)
        .where(
          and(
            isNull(students.deletedAt),
            or(eq(students.mobileE164, e164), eq(students.whatsappE164, e164))
          )
        );

      for (const s of matchedStudents) {
        await withTenant(s.organizationId, async (tx) => {
          await tx
            .update(notificationPreferences)
            .set({
              whatsappOptIn: false,
              optedOutAt: new Date(),
              optOutReason: "USER_REPLIED_STOP",
            })
            .where(
              and(
                eq(notificationPreferences.organizationId, s.organizationId),
                eq(notificationPreferences.studentId, s.id)
              )
            );

          await tx
            .insert(whatsappConsents)
            .values({
              organizationId: s.organizationId,
              studentId: s.id,
              utilityOptIn: false,
              marketingOptIn: false,
              consentSource: "WHATSAPP_INBOUND_STOP",
              optedOutAt: new Date(),
              optOutReason: "USER_REPLIED_STOP",
            })
            .onConflictDoUpdate({
              target: [whatsappConsents.organizationId, whatsappConsents.studentId],
              set: {
                utilityOptIn: false,
                marketingOptIn: false,
                optedOutAt: new Date(),
                optOutReason: "USER_REPLIED_STOP",
                updatedAt: new Date(),
              },
            });
        });
        optOutsProcessed += 1;
      }
    } catch {
      // ignore unparseable inbound phone
    }
  }

  return { updatedStatuses, billedCount, deduplicatedEvents, optOutsProcessed };
}

/**
 * Non-blocking event helper integrating LibraryOS events into unified WhatsApp billing & queue lifecycle.
 */
export async function triggerLibraryEventNotification(params: {
  organizationId: string;
  branchId: string;
  studentId: string;
  templateKey:
    | "WELCOME_REGISTRATION"
    | "MEMBERSHIP_ACTIVE"
    | "PAYMENT_RECEIPT"
    | "CASH_VERIFIED"
    | "MEMBERSHIP_RENEWED"
    | "ENQUIRY_FOLLOWUP"
    | "OFFER_PROMO";
  variables?: string[];
  idempotencyKey: string;
  language?: "en" | "hi";
  enqueueOnly?: boolean;
}) {
  try {
    return await queueAndSendWhatsappMessage({
      organizationId: params.organizationId,
      branchId: params.branchId,
      studentId: params.studentId,
      templateKey: params.templateKey,
      variables: params.variables,
      idempotencyKey: params.idempotencyKey,
      language: params.language,
      enqueueOnly: params.enqueueOnly ?? true,
    });
  } catch {
    return { dispatched: false, queued: false };
  }
}

/**
 * Scans active memberships due in configured pre-due & post-expiry days and queues idempotent reminders.
 */
export async function scheduleMembershipRenewalReminders(): Promise<{ scheduled: number }> {
  const db = getAdminDb();
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  const candidates = await db
    .select({
      organizationId: memberships.organizationId,
      branchId: memberships.branchId,
      studentId: memberships.studentId,
      membershipId: memberships.id,
      endDate: memberships.endDate,
      studentName: students.fullName,
      offsets: librarySettings.reminderOffsetsDays,
      postExpiryOffsets: librarySettings.postExpiryReminderDays,
    })
    .from(memberships)
    .innerJoin(students, eq(memberships.studentId, students.id))
    .leftJoin(
      librarySettings,
      and(
        eq(librarySettings.organizationId, memberships.organizationId),
        eq(librarySettings.branchId, memberships.branchId)
      )
    )
    .where(eq(memberships.status, "ACTIVE"));

  let scheduled = 0;
  for (const row of candidates) {
    const end = new Date(`${row.endDate}T00:00:00Z`);
    const cur = new Date(`${todayStr}T00:00:00Z`);
    const daysLeft = Math.round((end.getTime() - cur.getTime()) / (24 * 60 * 60 * 1000));
    const offsets = row.offsets ?? [3, 0];
    const postOffsets = row.postExpiryOffsets ?? [1, 3, 7];

    let templateKey: string | null = null;
    if (offsets.includes(daysLeft)) {
      templateKey = daysLeft === 0 ? "EXPIRY_0D" : `RENEWAL_${daysLeft}D`;
    } else if (daysLeft < 0 && postOffsets.includes(Math.abs(daysLeft))) {
      templateKey = `OVERDUE_${Math.abs(daysLeft)}D`;
    }

    if (templateKey) {
      const idempKey = `${row.organizationId}:${row.membershipId}:${templateKey}:${todayStr}`;
      try {
        const res = await queueAndSendWhatsappMessage({
          organizationId: row.organizationId,
          branchId: row.branchId,
          studentId: row.studentId,
          templateKey,
          idempotencyKey: idempKey,
          variables: [row.studentName, row.endDate],
        });
        if (res.dispatched || res.queued) scheduled += 1;
      } catch {
        // Quota or plan restriction is recorded without crashing global cron sweep
      }
    }
  }

  return { scheduled };
}
