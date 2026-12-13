-- Branch walkthrough video + Seat occupant gender (BOY/GIRL) + Video timestamp markers

ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS walkthrough_video_key TEXT;

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS gender TEXT;

ALTER TABLE seats
  ADD COLUMN IF NOT EXISTS occupant_gender TEXT,
  ADD COLUMN IF NOT EXISTS video_timestamp_sec INTEGER;
