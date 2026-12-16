# Admin Mail Center

Open /admin/mail or /en/admin/mail with the mail_center permission. The entry is separate from Email notifications. A mailbox appears only after an explicit grant. Choose an address to filter or use All inboxes. Every row identifies the receiving account. Conversations group related messages within the current page and account. Search matches headers and text. The end date is exclusive. The list refreshes every minute while visible.

Select rows for bulk moves or read status. Move messages to Trash before permanent deletion, which needs mail_delete and confirmation. Reply locks the sender to the receiving mailbox. New messages show only send-enabled addresses. Use the HTML checkbox and formatting controls for rich text. Signatures are appended by the server on send. A saved draft is a snapshot. Accepted means queued, not delivered. If status is uncertain, ask an operator to check the queue before creating another send request.

Under Accounts, administrators with mail_manage can enable configured domains, create mailboxes, add aliases, assign administrator UUIDs and send rights, set quota and signature, forward a copy to another local mailbox, rotate credentials or disable access. Retiring an account requires mail_delete and typed confirmation. Storage and unread data are visible for granted accounts.

This module uses the existing admin gate, profile theme and Persian/English routes. No public environment variable, mailbox password or browser mail connection is needed. Deploy after the Backend and Platform changes. Run npx playwright test mail.spec.ts for mocked Chromium and WebKit checks. A 414-pixel viewport approximates an iPhone 6s Plus and does not certify a historical Safari release.
