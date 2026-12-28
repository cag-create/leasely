CREATE TABLE IF NOT EXISTS purchase_quotes (
 offer varchar(40) PRIMARY KEY,price int NOT NULL,down int NOT NULL,bps int NOT NULL,months int NOT NULL
);
CREATE TABLE IF NOT EXISTS purchase_responses (
 requestId int PRIMARY KEY,offer varchar(40) NOT NULL,owner int NOT NULL,recipient varchar(320) NOT NULL,
 snapshot text NOT NULL,digest varchar(64) UNIQUE,expires timestamp NOT NULL,sentAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
 answer varchar(16),typedName varchar(160),answeredAt timestamp NULL
);
