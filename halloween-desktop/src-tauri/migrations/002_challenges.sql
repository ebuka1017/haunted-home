-- The three challenges picked for each local day, so the set stays stable even if
-- weapons unlock during the day.
CREATE TABLE daily_challenges (
    day           TEXT PRIMARY KEY, -- local date, YYYY-MM-DD
    challenge_ids TEXT NOT NULL     -- JSON array of challenge ids
);
