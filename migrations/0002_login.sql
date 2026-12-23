CREATE TABLE login_fails (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX login_fails_ip ON login_fails(ip, at);
