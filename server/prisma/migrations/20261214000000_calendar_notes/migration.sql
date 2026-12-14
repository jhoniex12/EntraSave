BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[CalendarNote] (
    [id] NVARCHAR(1000) NOT NULL,
    [userId] NVARCHAR(1000) NOT NULL,
    [date] DATE NOT NULL,
    [title] NVARCHAR(120) NOT NULL,
    [details] NVARCHAR(1000),
    [repeat] NVARCHAR(1000) NOT NULL CONSTRAINT [CalendarNote_repeat_df] DEFAULT 'NONE',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [CalendarNote_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [CalendarNote_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [CalendarNote_userId_date_idx] ON [dbo].[CalendarNote]([userId], [date]);

-- AddForeignKey
ALTER TABLE [dbo].[CalendarNote] ADD CONSTRAINT [CalendarNote_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- RBAC data: grant the notes permissions to the existing USER and SUPERADMIN
-- roles so deployed databases work without re-running the seed. Idempotent, and
-- a no-op on a fresh database where the seed creates roles afterwards.
INSERT INTO [dbo].[Permission] ([id], [key], [name])
SELECT CONVERT(NVARCHAR(1000), NEWID()), p.[key], p.[key]
FROM (VALUES (N'notes.read'), (N'notes.write')) AS p([key])
WHERE NOT EXISTS (SELECT 1 FROM [dbo].[Permission] x WHERE x.[key] = p.[key]);

INSERT INTO [dbo].[RolePermission] ([roleId], [permissionId])
SELECT r.[id], p.[id]
FROM [dbo].[Role] r
CROSS JOIN [dbo].[Permission] p
WHERE r.[key] IN (N'USER', N'SUPERADMIN')
  AND p.[key] IN (N'notes.read', N'notes.write')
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
