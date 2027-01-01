BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[AccountShare] (
    [id] NVARCHAR(1000) NOT NULL,
    [accountId] NVARCHAR(1000) NOT NULL,
    [ownerId] NVARCHAR(1000) NOT NULL,
    [viewerId] NVARCHAR(1000) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AccountShare_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AccountShare_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [AccountShare_accountId_viewerId_key] UNIQUE NONCLUSTERED ([accountId],[viewerId])
);

-- CreateTable
CREATE TABLE [dbo].[AccountShareInvite] (
    [id] NVARCHAR(1000) NOT NULL,
    [accountId] NVARCHAR(1000) NOT NULL,
    [ownerId] NVARCHAR(1000) NOT NULL,
    [tokenHash] NVARCHAR(64) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [acceptedAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AccountShareInvite_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AccountShareInvite_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [AccountShareInvite_tokenHash_key] UNIQUE NONCLUSTERED ([tokenHash])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AccountShare_ownerId_accountId_idx] ON [dbo].[AccountShare]([ownerId], [accountId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AccountShare_viewerId_idx] ON [dbo].[AccountShare]([viewerId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AccountShareInvite_ownerId_accountId_idx] ON [dbo].[AccountShareInvite]([ownerId], [accountId]);

-- AddForeignKey
ALTER TABLE [dbo].[AccountShare] ADD CONSTRAINT [AccountShare_accountId_fkey] FOREIGN KEY ([accountId]) REFERENCES [dbo].[Account]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AccountShare] ADD CONSTRAINT [AccountShare_ownerId_fkey] FOREIGN KEY ([ownerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AccountShare] ADD CONSTRAINT [AccountShare_viewerId_fkey] FOREIGN KEY ([viewerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AccountShareInvite] ADD CONSTRAINT [AccountShareInvite_accountId_fkey] FOREIGN KEY ([accountId]) REFERENCES [dbo].[Account]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AccountShareInvite] ADD CONSTRAINT [AccountShareInvite_ownerId_fkey] FOREIGN KEY ([ownerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- RBAC data: grant accounts.share to the existing USER and SUPERADMIN roles so
-- deployed databases work without re-running the seed. Idempotent, and a no-op
-- on a fresh database where the seed creates roles afterwards.
INSERT INTO [dbo].[Permission] ([id], [key], [name])
SELECT CONVERT(NVARCHAR(1000), NEWID()), p.[key], p.[key]
FROM (VALUES (N'accounts.share')) AS p([key])
WHERE NOT EXISTS (SELECT 1 FROM [dbo].[Permission] x WHERE x.[key] = p.[key]);

INSERT INTO [dbo].[RolePermission] ([roleId], [permissionId])
SELECT r.[id], p.[id]
FROM [dbo].[Role] r
CROSS JOIN [dbo].[Permission] p
WHERE r.[key] IN (N'USER', N'SUPERADMIN')
  AND p.[key] = N'accounts.share'
  AND NOT EXISTS (
    SELECT 1 FROM [dbo].[RolePermission] rp
    WHERE rp.[roleId] = r.[id] AND rp.[permissionId] = p.[id]
  );

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
