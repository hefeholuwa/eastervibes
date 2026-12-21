# Ember

Gather around the fire. Ember is a real-time community board built for Christian wilderness retreats, camps, worship nights, and fellowship gatherings.

## Features

- Join rooms in seconds with a 6-character room code or invite link
- Share sticky notes, photos with captions, reactions, and threaded comments
- Three live visual themes: Hearth, Mist, and Pine
- Content lanes with one-click presets for Prayer, Testimony, Gratitude, and Photos
- Host controls: pause posting, lock board, anonymous mode, approval queue, pin featured posts, prompt banner, and end or reopen events
- Event summary with reactions, comments, top posts, most active contributors, copyable recap, and printable PDF export

## Run Locally

Prerequisites: Node.js 18 or newer.

1. Install dependencies:
   `npm install`
2. Configure your Firebase values in `.env.local` using `.env.example` as a reference.
3. Start the dev server:
   `npm run dev`
4. Verify types and production build:
   `npm run lint && npm run build`
