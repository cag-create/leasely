ALTER TABLE buyer_requests ADD approvedAt timestamp NULL, ADD approvedBy int NULL, ADD alertAt timestamp NULL, ADD aiReview text NULL, ADD nextWork timestamp NULL, ADD attempts int NOT NULL DEFAULT 0;
ALTER TABLE deal_files ADD requestId int NULL, ADD otpHash varchar(64) NULL, ADD otpUntil timestamp NULL, ADD failures int NOT NULL DEFAULT 0, ADD signedAt timestamp NULL, ADD signature text NULL, ADD signedContent mediumtext NULL;
ALTER TABLE marketplace_listings ADD screeningTerms text NULL, ADD holdingTerms text NULL;
ALTER TABLE rental_applications ADD leaseLength varchar(80) NULL, ADD applicationTerms text NULL, ADD alertAt timestamp NULL, ADD alertDue timestamp NULL, ADD alertAttempts int NOT NULL DEFAULT 0;
