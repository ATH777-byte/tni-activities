# INDONESIAN ACTIVITIES — Prefix Bot

Standalone Discord Gateway process for the agreed `?` prefix commands. It does not replace or modify the existing Supabase slash-command interaction function.

## Commands

- `?mabestni` — Mabes TNI information; intentionally does not display an invitation URL.
- `?tnial` — TNI AL invitation.
- `?tniad` — unavailable notice.
- `?tniau` — unavailable notice.
- `?pemerintahan` — Pemerintahan invitation.

Unknown prefix commands are ignored.

## Railway deployment

1. Create a Railway service from this GitHub repository.
2. Set the service **Root Directory** to `/discord-prefix-bot`.
3. Add the variable `DISCORD_BOT_TOKEN` using the existing bot's token. Keep it private; do not commit it.
4. In the Discord Developer Portal, enable **Message Content Intent** for the bot.
5. Deploy. Railway uses `npm start` automatically from this package.

The bot needs permission to view channels and read/send messages in the intended server channels. Keep the existing bot's slash-command permissions and configuration unchanged.
