const { RTCPeerConnection, RTCSessionDescription } = require('wrtc');
const { EventEmitter } = require('events');
const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');
const DataChannelManager = require('./DataChannelManager');

class Server extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = {
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302'] },
        { urls: ['stun:stun1.l.google.com:19302'] }
      ],
      ...config
    };
    this.peers = new Map();
    this.datachannels = new Map();
    this.logger = logger;
  }

  async createPeerConnection(peerId) {
    const pc = new RTCPeerConnection({
      iceServers: this.config.iceServers
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.emit('ice-candidate', {
          peerId,
          candidate: event.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      this.logger.info(`[${peerId}] Connection state: ${pc.connectionState}`);
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.removePeer(peerId);
      }
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  async handleOffer(peerId, offer) {
    try {
      let pc = this.peers.get(peerId);
      if (!pc) {
        pc = await this.createPeerConnection(peerId);
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      this.logger.info(`[${peerId}] Answer created`);
      return answer;
    } catch (error) {
      this.logger.error(`[${peerId}] Error handling offer:`, error);
      throw error;
    }
  }

  async addIceCandidate(peerId, candidate) {
    try {
      const pc = this.peers.get(peerId);
      if (pc) {
        await pc.addIceCandidate(candidate);
      }
    } catch (error) {
      this.logger.error(`[${peerId}] Error adding ICE candidate:`, error);
    }
  }

  setupDataChannel(peerId, dataChannel) {
    const dcManager = new DataChannelManager(dataChannel, peerId);
    this.datachannels.set(peerId, dcManager);

    dataChannel.onopen = () => {
      this.logger.info(`[${peerId}] DataChannel opened`);
      this.emit('datachannel-open', { peerId });
    };

    dataChannel.onclose = () => {
      this.logger.info(`[${peerId}] DataChannel closed`);
      this.datachannels.delete(peerId);
    };

    dataChannel.onerror = (error) => {
      this.logger.error(`[${peerId}] DataChannel error:`, error);
    };

    dataChannel.onmessage = (event) => {
      dcManager.handleMessage(event.data);
    };

    return dcManager;
  }

  removePeer(peerId) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    this.datachannels.delete(peerId);
    this.emit('peer-removed', { peerId });
  }

  getDataChannel(peerId) {
    return this.datachannels.get(peerId);
  }

  getAllPeers() {
    return Array.from(this.peers.keys());
  }
}

module.exports = Server;