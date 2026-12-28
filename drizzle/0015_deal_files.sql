CREATE TABLE IF NOT EXISTS deal_files (
 id int PRIMARY KEY AUTO_INCREMENT, owner int NOT NULL, offer varchar(40), lease int,
 label varchar(140) NOT NULL, category varchar(60) NOT NULL, content mediumtext NOT NULL,
 recipient varchar(320), accessDigest varchar(64), expires timestamp NULL,
 created timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(owner), INDEX(accessDigest)
);
