const express = require('express');
const cors = require('cors');
const path = require('path');
const Server = require('./server/Server');
const logger = require('./utils/logger');
const StatsCollector = require('./utils/StatsCollector');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// WebRTC Server
const wrtcServer = new Server();
const statsCollector = new StatsCollector();
const activeSessions = new Map();

// Routes

// Create new session
app.post('/api/session/create', (req, res) => {
  const sessionId = require('crypto').randomUUID();
  activeSessions.set(sessionId, { peers: new Map() });
  logger.info(`Session created: ${sessionId}`);
  res.json({ sessionId });
});

// Handle WebRTC offer
app.post('/api/offer', async (req, res) => {
  try {
    const { peerId, offer, sessionId } = req.body;

    if (!peerId || !offer) {
      return res.status(400).json({ error: 'Missing peerId or offer' });
    }

    const answer = await wrtcServer.handleOffer(peerId, offer);
    
    if (sessionId && activeSessions.has(sessionId)) {
      activeSessions.get(sessionId).peers.set(peerId, { offer });
    }

    res.json({ answer });
  } catch (error) {
    logger.error('Error handling offer:', error);
    res.status(500).json({ error: error.message });
  }
});

// Handle ICE candidates
app.post('/api/ice-candidate', async (req, res) => {
  try {
    const { peerId, candidate } = req.body;
    await wrtcServer.addIceCandidate(peerId, candidate);
    res.json({ success: true });
  } catch (error) {
    logger.error('Error adding ICE candidate:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get server stats
app.get('/api/stats', (req, res) => {
  const peers = wrtcServer.getAllPeers();
  const stats = {
    peers: peers.length,
    datachannels: wrtcServer.datachannels.size,
    activeSessions: activeSessions.size,
    timestamp: new Date().toISOString()
  };
  res.json(stats);
});

// Get peer stats
app.get('/api/stats/:peerId', (req, res) => {
  const { peerId } = req.params;
  const dcManager = wrtcServer.getDataChannel(peerId);
  
  if (!dcManager) {
    return res.status(404).json({ error: 'Peer not found' });
  }

  res.json(dcManager.getStats());
});

// Remove peer
app.post('/api/peer/:peerId/remove', (req, res) => {
  const { peerId } = req.params;
  wrtcServer.removePeer(peerId);
  logger.info(`Peer removed: ${peerId}`);
  res.json({ success: true });
});

// Server-Sent Events for real-time updates
app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const handlers = {
    'ice-candidate': (data) => sendEvent('ice-candidate', data),
    'datachannel-open': (data) => sendEvent('datachannel-open', data),
    'peer-removed': (data) => sendEvent('peer-removed', data)
  };

  Object.entries(handlers).forEach(([event, handler]) => {
    wrtcServer.on(event, handler);
  });

  req.on('close', () => {
    Object.entries(handlers).forEach(([event, handler]) => {
      wrtcServer.removeListener(event, handler);
    });
    res.end();
  });
});

// Error handling
app.use((err, req, res, next) => {
  logger.error('Express error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  logger.info(`Telemost DataChannel Server running on http://localhost:${PORT}`);
  logger.info(`WebUI available at http://localhost:${PORT}`);
});