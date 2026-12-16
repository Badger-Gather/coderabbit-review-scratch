-- Rollback for 052_passkeys. Dropping the two tables ends passkey sign-in completely: no attempt
-- can complete and no Auth0 account is bound to anybody. Sessions already opened with method
-- 'auth0' are refused by readSession from the moment the `auth0_signin` setting or the
-- configuration is gone; delete them outright if the rollback is meant to be immediate.
DROP TABLE IF EXISTS auth0_signin_attempts;
DROP TABLE IF EXISTS auth0_identities;
