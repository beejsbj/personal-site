---
title: "chat-scrobbler"
summary: "A local search for conversations across ChatGPT, Claude and Gemini, including the branches you left behind when you edited a prompt."
year: 2026
dateLabel: "2026"
role: "Personal design & development"
location: "Personal project"
tools:
  - "SQLite FTS5"
  - "JSON"
  - "MCP"
featured: false
status: "selected"
cover: "/images/projects/chat-scrobbler.png"
links:
  - label: "Source"
    url: "https://github.com/beejsbj/chat-scrobbler"
media:
  - type: "image"
    src: "/images/projects/chat-scrobbler.png"
    alt: "A magnifying glass over a folder of coloured speech bubbles labelled chat-scrobbler."
    width: 1200
    height: 630
order: 3
tags:
  - "search"
  - "browser extension"
  - "open source"
hidden: false
---

## Which chat was that in?

I can remember a phrase from a conversation and have no idea which app I had it in. After a few years of going back and forth between ChatGPT, Claude and Gemini, I wanted one place to look.

I built a browser extension that sends conversations to a small server on my computer. I can turn sync off for an individual chat. If I edit a question and the conversation forks, I can still search the answer to the first version.

## Keeping the original

The server saves the raw response before it tries to make sense of it. I translate the different shapes of a conversation into a common JSON file for each chat, then index the messages in SQLite. That separation means I can fix a parser and rebuild the index without asking the service for the conversation again.

I can look up a phrase from the command line or give a local agent read-only access to the same search through MCP.
