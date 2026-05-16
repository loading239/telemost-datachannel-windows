const { RTCPeerConnection, RTCSessionDescription } = require('wrtc');
const { EventEmitter } = require('events');
const logger = require('../utils/logger');
const DataChannelClient = require('./DataChannelClient');

class Client extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = {
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302'] },
        { urls: ['stun:stun1.l.google.com:19302'] }
      ],
      ...config
    };
    this.pc = null;
    this.datachannel = null;
    this.logger = logger;
  }

  async initialize() {
    try {
      this.pc = new RTCPeerConnection({
        iceServers: this.config.iceServers
      });

      this.pc.onicecandidate = (event) => {
        if (event.candidate) {
          this.emit('ice-candidate', event.candidate);
        }
      };

      this.pc.onconnectionstatechange = () => {
        this.logger.info(`Connection state: ${this.pc.connectionState}`);
        this.emit('connection-state-change', this.pc.connectionState);
      };

      this.pc.ondatachannel = (event) => {
        this.logger.info('DataChannel received from remote peer');
        this.datachannel = new DataChannelClient(event.channel);
        this.emit('datachannel-open', this.datachannel);
      };

      this.logger.info('Client initialized');
    } catch (error) {
      this.logger.error('Error initializing client:', error);
      throw error;
    }
  }

  async createDataChannel(label = 'filetransfer') {
    if (!this.pc) {
      throw new Error('Client not initialized');
    }
    const dc = this.pc.createDataChannel(label, {
      ordered: true
    });
    this.datachannel = new DataChannelClient(dc);
    return this.datachannel;
  }

  async createOffer() {
    try {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.logger.info('Offer created');
      return offer;
    } catch (error) {
      this.logger.error('Error creating offer:', error);
      throw error;
    }
  }

  async handleAnswer(answer) {
    try {
      await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      this.logger.info('Answer handled');
    } catch (error) {
      this.logger.error('Error handling answer:', error);
      throw error;
    }
  }

  async addIceCandidate(candidate) {
    try {
      if (this.pc) {
        await this.pc.addIceCandidate(candidate);
      }
    } catch (error) {
      this.logger.error('Error adding ICE candidate:', error);
    }
  }

  close() {
    if (this.pc) {
      this.pc.close();
      this.logger.info('Client closed');
    }
  }

  getConnectionState() {
    return this.pc ? this.pc.connectionState : 'closed';
  }
}

module.exports = Client;