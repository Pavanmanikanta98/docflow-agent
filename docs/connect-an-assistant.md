# Connect an AI assistant

Your assistant can send invoices and contracts to DocFlow and read the results.
**It can't approve anything.** If a document is held, you get a link and decide in your browser.

## Set it up

You need [uv](https://docs.astral.sh/uv/) and an assistant that supports local MCP servers.

1. Open [Your documents](https://docflow-agent.vercel.app/documents) and press **Connect an assistant**.
2. Copy the settings into your assistant's MCP settings.
3. Change `DOCFLOW_FOLDER` to a folder on your computer. The assistant can only send files from there.
4. Restart the assistant and ask: *"Send invoice.pdf to DocFlow and tell me what it says."*

## What it can do

| Tool | What it does |
|---|---|
| `send_document` | Sends a PDF, PNG or JPG from your folder |
| `check_document` | Says if it is ready, still working, or needs you, and why |
| `get_approved_data` | Returns the accepted values and the line each came from |

## Good to know

- Treat the code like a password: whoever has it can read your documents here. You can cancel it on the same page.
- It uses the same daily limit as your browser.
- Open review links in the browser you connected from. Other browsers can't see your documents.
- This is a demo. Don't send confidential documents.
