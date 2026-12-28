CREATE TABLE IF NOT EXISTS buyer_offers (
 code varchar(40) PRIMARY KEY, owner int NOT NULL, title varchar(180) NOT NULL, kind varchar(32) NOT NULL,
 terms text NOT NULL, visibility varchar(12) NOT NULL DEFAULT 'link', created timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX(owner), INDEX(visibility)
);
CREATE TABLE IF NOT EXISTS buyer_requests (
 id int PRIMARY KEY AUTO_INCREMENT, offer varchar(40) NOT NULL, name varchar(160) NOT NULL, email varchar(320) NOT NULL,
 address varchar(300) NOT NULL, phone varchar(40) NOT NULL, down decimal(13,2) NOT NULL,
 monthly decimal(13,2) NOT NULL, income decimal(13,2) NOT NULL, proposal text NOT NULL, reviewed tinyint NOT NULL DEFAULT 0,
 created timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(offer)
);
