CREATE TABLE IF NOT EXISTS association_sites (
 slug VARCHAR(50) PRIMARY KEY,
 owner INT NOT NULL,
 name VARCHAR(140) NOT NULL,
 description TEXT NOT NULL,
 email VARCHAR(254) NOT NULL,
 phone VARCHAR(32) NOT NULL,
 instructions TEXT NOT NULL,
 paymentUrl VARCHAR(255) NOT NULL,
 color VARCHAR(7) NOT NULL,
 published TINYINT NOT NULL DEFAULT 0,
 INDEX association_owner (owner)
) DEFAULT CHARSET=utf8mb4;
UPDATE user_subscriptions SET portalSubdomain=NULL WHERE portalSubdomain='';
CREATE UNIQUE INDEX unique_manager_portal ON user_subscriptions(portalSubdomain);
