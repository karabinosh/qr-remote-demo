// Minimal demo of the KaraFun-style "Remote Control" pattern:
// host page opens a session -> gets a short room code -> code is rendered as a QR
// pointing at /remote?code=XXXX -> a guest's phone browser scans it, joins over
// WebSocket, and can push songs into a shared queue that the host sees live.

const path = require('path');
const os = require('os');
const http = require('http');
const express = require('express');
const QRCode = require('qrcode');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 4100;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid confusion

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

/** @type {Map<string, { hostWs: import('ws').WebSocket | null, remotes: Set<import('ws').WebSocket>, queue: {id:number,title:string,singer:string}[], nextId: number }>} */
const rooms = new Map();

function getLanUrl() {
  // A public tunnel/domain (e.g. from ngrok/Cloudflare/localtunnel or a real
  // cloud deploy) takes priority — that's what lets a guest join from any
  // network, not just the host's own Wi-Fi. Mirrors how KaraFun's QR points
  // at app.karafun.com/<code> (their cloud relay) instead of a LAN address.
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  // Render sets this automatically for every web service — no manual config needed there.
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '');

  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return `http://${net.address}:${PORT}`;
      }
    }
  }
  return `http://localhost:${PORT}`;
}

function generateCode(length = 4) {
  let code;
  do {
    code = Array.from({ length }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function send(ws, msg) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcastQueue(code) {
  const room = rooms.get(code);
  if (!room) return;
  const payload = { type: 'queueUpdated', queue: room.queue };
  send(room.hostWs, payload);
  for (const remoteWs of room.remotes) send(remoteWs, payload);
}

function broadcastParticipants(code) {
  const room = rooms.get(code);
  if (!room) return;
  send(room.hostWs, { type: 'participants', count: room.remotes.size });
}

wss.on('connection', (ws) => {
  let joinedCode = null;
  let role = null; // 'host' | 'remote'

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'createRoom') {
      const code = generateCode();
      rooms.set(code, { hostWs: ws, remotes: new Set(), queue: [], nextId: 1 });
      joinedCode = code;
      role = 'host';

      const remoteUrl = `${getLanUrl()}/remote.html?code=${code}`;
      const qrDataUrl = await QRCode.toDataURL(remoteUrl, { margin: 1, scale: 6 });

      send(ws, { type: 'roomCreated', code, remoteUrl, qrDataUrl });
      return;
    }

    if (msg.type === 'joinRoom') {
      const code = String(msg.code || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(ws, { type: 'error', message: `Room "${code}" not found. Check the code and try again.` });
        return;
      }
      room.remotes.add(ws);
      joinedCode = code;
      role = 'remote';

      send(ws, { type: 'joined', code, queue: room.queue });
      broadcastParticipants(code);
      return;
    }

    if (msg.type === 'addSong' && role === 'remote' && joinedCode) {
      const room = rooms.get(joinedCode);
      if (!room) return;
      const title = String(msg.title || '').trim().slice(0, 120);
      const singer = String(msg.singer || '').trim().slice(0, 60) || 'Гость';
      if (!title) return;
      room.queue.push({ id: room.nextId++, title, singer });
      broadcastQueue(joinedCode);
      return;
    }

    if (msg.type === 'removeSong' && role === 'host' && joinedCode) {
      const room = rooms.get(joinedCode);
      if (!room) return;
      room.queue = room.queue.filter((item) => item.id !== msg.id);
      broadcastQueue(joinedCode);
      return;
    }
  });

  ws.on('close', () => {
    if (!joinedCode) return;
    const room = rooms.get(joinedCode);
    if (!room) return;

    if (role === 'host') {
      // Host left: kick remotes and tear down the room.
      for (const remoteWs of room.remotes) send(remoteWs, { type: 'hostLeft' });
      rooms.delete(joinedCode);
    } else if (role === 'remote') {
      room.remotes.delete(ws);
      broadcastParticipants(joinedCode);
    }
  });
});

server.listen(PORT, () => {
  console.log(`QR remote demo running:`);
  console.log(`  Host:   http://localhost:${PORT}/host.html`);
  console.log(`  Remote: ${getLanUrl()}/remote.html?code=XXXX`);
});
