BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[CalendarNoteDone] (
    [noteId] NVARCHAR(1000) NOT NULL,
    [userId] NVARCHAR(1000) NOT NULL,
    [date] DATE NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [CalendarNoteDone_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [CalendarNoteDone_pkey] PRIMARY KEY CLUSTERED ([noteId],[date])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [CalendarNoteDone_userId_date_idx] ON [dbo].[CalendarNoteDone]([userId], [date]);

-- AddForeignKey
ALTER TABLE [dbo].[CalendarNoteDone] ADD CONSTRAINT [CalendarNoteDone_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE [dbo].[CalendarNoteDone] ADD CONSTRAINT [CalendarNoteDone_noteId_fkey] FOREIGN KEY ([noteId]) REFERENCES [dbo].[CalendarNote]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

