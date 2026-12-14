-- Sign in with Apple: the user's stable Apple id (the `sub` claim).
-- Nullable provider ids need a filtered unique index: a plain SQL Server unique
-- constraint allows only one NULL. Dynamic SQL keeps the batch compiling before
-- the column exists (same pattern as self_managed_auth).
BEGIN TRY

BEGIN TRAN;

IF COL_LENGTH(N'dbo.User', N'appleId') IS NULL
  ALTER TABLE [dbo].[User] ADD [appleId] NVARCHAR(255) NULL;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE [name] = N'User_appleId_unique_not_null'
    AND [object_id] = OBJECT_ID(N'[dbo].[User]')
)
  EXEC(N'CREATE UNIQUE NONCLUSTERED INDEX [User_appleId_unique_not_null]
    ON [dbo].[User]([appleId]) WHERE [appleId] IS NOT NULL');

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE [name] = N'User_appleId_idx'
    AND [object_id] = OBJECT_ID(N'[dbo].[User]')
)
  EXEC(N'CREATE NONCLUSTERED INDEX [User_appleId_idx]
    ON [dbo].[User]([appleId])');

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
