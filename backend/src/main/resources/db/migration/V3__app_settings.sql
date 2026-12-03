CREATE TABLE app_setting (
    setting_key TEXT NOT NULL PRIMARY KEY,
    ciphertext TEXT,
    plaintext TEXT,
    secret BOOLEAN NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
