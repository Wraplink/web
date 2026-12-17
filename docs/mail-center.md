# Admin Mail Center

Open /admin/mail or /en/admin/mail with the mail_center permission. The entry is separate from Email notifications. A mailbox appears only after an explicit grant. Choose an address to filter or use All inboxes. Every row identifies the receiving account. Conversations group related messages within the current page and account. Search matches headers and text. The end date is exclusive. The list refreshes every minute while visible.

Select rows for bulk moves or read status. Move messages to Trash before permanent deletion, which needs mail_delete and confirmation. Reply locks the sender to the receiving mailbox. New messages show only send-enabled addresses. Use the HTML checkbox and formatting controls for rich text. Signatures are appended by the server on send. A saved draft is a snapshot. Accepted means queued, not delivered. If status is uncertain, ask an operator to check the queue before creating another send request.

Under Accounts, administrators with mail_manage can enable configured domains, create mailboxes, add aliases, search administrators by name or email and assign send rights, set quota and signature, forward a copy to another local mailbox, rotate credentials or disable access. Retiring an account requires mail_delete and typed confirmation. Storage and unread data are visible for granted accounts.

This module uses the existing admin gate, profile theme and Persian/English routes. No public environment variable, mailbox password or browser mail connection is needed. Deploy after the Backend and Platform changes. Run npx playwright test mail.spec.ts mailbox-editor.spec.ts for mocked Chromium and WebKit checks. A 414-pixel viewport approximates an iPhone 6s Plus and does not certify a historical Safari release.

## Verify access before rollout

Use two test mailboxes and two administrator sessions. Give the first administrator both mailboxes with send rights. Give the second read access to one mailbox only.

- Send a distinct test message to each address. In All inboxes, verify the first administrator sees both account labels and the second sees only the granted address.
- Open a received message and choose Reply. Check the locked sender and confirm the reply appears in the receiving account’s Sent folder. The read-only administrator should have no send option for that account.
- Save and reopen a draft with an attachment. Move a message to Archive and restore it. Use disposable mail for permanent deletion tests.
- Check English and Persian at desktop and mobile widths. Switch between Midnight Black and Arctic Frost. Verify the reading pane, account dialog and sender selector stay legible.

If Mail Center is absent, check the deployment flag and the administrator’s `mail_center` permission. If it opens with no accounts, check the domain, mailbox status and individual grants. Use the [Backend permission guide](https://github.com/Wraplink/backend/blob/main/docs/mail-center.md) to distinguish mailbox management from reading and sending.

## Creating and editing a mailbox

Open Accounts and choose Add account. Enter the local part, select a configured domain and check its delivery status. The address is fixed after creation. Storage defaults to 1 GiB. Switching to MiB displays 1,024 without changing the byte count. Usage appears only when the signed-in administrator has mailbox access and IMAP reports it.

Use Enter or + to add aliases. Select an active local mailbox for a forwarded copy. The original remains in the source mailbox. Remove a grant to revoke read access. Send is independent for each assigned reader and starts off. The plain-text signature is appended by the server, including for HTML messages.

Save retains all existing settings unless changed. Credential rotation requires an explicit selection under Advanced settings. Cancel or Escape prompts before discarding edits. On a validation failure, correct the highlighted field and retry. A failed administrator search does not remove existing assignments. Install the matching Backend update first.
