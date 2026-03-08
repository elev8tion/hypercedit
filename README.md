## HyperEdit

This app was created using https://getmocha.com.
Need help or want to join the community? Join our [Discord](https://discord.gg/shDEGBSe2d).

To run the devserver:
```
npm install
npm run dev
```

Assets
- Start the local FFmpeg server in a second terminal: `npm run ffmpeg-server`.
- Import media via the Assets panel: click `+` to select files, use `Folder` to bulk-import a directory, or click `Mediaassets` to import everything from the repo’s `mediaassets/` folder.
- Alternatively via API: `curl -X POST http://localhost:3333/session/<ID>/import-mediaassets` (use the current session ID). Optional query: `?dir=mediaassets&maxSizeMB=...`.
