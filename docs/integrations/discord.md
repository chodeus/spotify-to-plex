---
title: Discord notifications
parent: Integrations
nav_order: 5
---

# Discord notifications

Get a message in Discord when the nightly sync leaves something undone, for example a playlist that Spotify no longer has.

---

## Setup

1. In Discord, open **Server Settings → Integrations → Webhooks** and click **New Webhook**
2. Choose the channel, then click **Copy Webhook URL**
3. In Playlists to Plex, open **Settings → Notifications** and paste the address
4. Click **Send a test**, then **Save**

{: .important }
Anyone who has the address can post in that channel, so treat it like a password. The app encrypts it with your `ENCRYPTION_KEY`, saves it in `notifications.json` in your storage folder, where only the app can read it, and never shows or logs it. Without a valid key it does not save the address; with another key you have to save it again. If you think someone else has it, delete the webhook in Discord and make a new one.

---

## When you get a message

After each nightly run: the main sync, SLSKD and Lidarr. The message lists what is new:

- A playlist or album that did not sync
- A Spotify account that could not be used
- A run that ended with an error
- Albums or songs that could not be sent to Lidarr or SLSKD

You get each problem once, not every night. If it is solved and comes back later, you get it again. After you save an address, also the same one, you get what is still open once more. A sync that you start yourself sends no message.

The message gives a short reason. The **Sync** page says more.

If the webhook is deleted in Discord, no message can arrive. **Settings → Notifications** then says that Discord does not know the address.
