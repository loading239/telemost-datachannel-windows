const { EventEmitter } = require('events');
const ChunkProcessor = require('../utils/ChunkProcessor');
const logger = require('../utils/logger');

const MESSAGE_TYPES = {
  HEADER: 'header',
  CHUNK: 'chunk',
  END: 'end',
  ACK: 'ack',
  ERROR: 'error'
};

class DataChannelManager extends EventEmitter {
  constructor(dataChannel, peerId) {
    super();
    this.dc = dataChannel;
    this.peerId = peerId;
    this.chunkProcessor = new ChunkProcessor();
    this.logger = logger;
    this.bufferedAmount = 0;
    this.maxBufferedAmount = 16 * 1024; // 16 KB
    this.stats = {
      messagesSent: 0,
      messagesReceived: 0,
      bytesSent: 0,
      bytesReceived: 0,
      errors: 0
    };
  }

  async sendData(fileData, fileId = null, metadata = {}) {
    try {
      const id = fileId || Date.now().toString();
      const chunks = this.chunkProcessor.splitIntoChunks(fileData, 8192);

      // Send header
      const header = {
        type: MESSAGE_TYPES.HEADER,
        id,
        totalChunks: chunks.length,
        size: fileData.length,
        metadata
      };
      this._sendMessage(header);

      // Send chunks
      for (let i = 0; i < chunks.length; i++) {
        const chunk = {
          type: MESSAGE_TYPES.CHUNK,
          id,
          seq: i,
          data: chunks[i].toString('base64')
        };
        await this._sendMessageWithBackpressure(chunk);
      }

      // Send end marker
      const end = {
        type: MESSAGE_TYPES.END,
        id,
        seq: chunks.length
      };
      this._sendMessage(end);

      this.logger.info(`[${this.peerId}] Sent ${chunks.length} chunks (${fileData.length} bytes)`);
      this.emit('data-sent', { id, chunks: chunks.length, bytes: fileData.length });
    } catch (error) {
      this.logger.error(`[${this.peerId}] Error sending data:`, error);
      this.stats.errors++;
      throw error;
    }
  }

  handleMessage(rawData) {
    try {
      const message = JSON.parse(rawData);
      this.stats.messagesReceived++;
      this.stats.bytesReceived += rawData.length;

      switch (message.type) {
        case MESSAGE_TYPES.HEADER:
          this._handleHeader(message);
          break;
        case MESSAGE_TYPES.CHUNK:
          this._handleChunk(message);
          break;
        case MESSAGE_TYPES.END:
          this._handleEnd(message);
          break;
        case MESSAGE_TYPES.ACK:
          this._handleAck(message);
          break;
        default:
          this.logger.warn(`[${this.peerId}] Unknown message type: ${message.type}`);
      }
    } catch (error) {
      this.logger.error(`[${this.peerId}] Error handling message:`, error);
      this.stats.errors++;
    }
  }

  _handleHeader(header) {
    this.emit('transfer-start', {
      id: header.id,
      totalChunks: header.totalChunks,
      size: header.size,
      metadata: header.metadata
    });
  }

  _handleChunk(chunk) {
    this.emit('chunk-received', {
      id: chunk.id,
      seq: chunk.seq,
      data: Buffer.from(chunk.data, 'base64')
    });
  }

  _handleEnd(end) {
    this.emit('transfer-end', {
      id: end.id,
      totalChunks: end.seq
    });
  }

  _handleAck(ack) {
    this.emit('ack-received', {
      id: ack.id,
      seq: ack.seq
    });
  }

  async _sendMessageWithBackpressure(message) {
    while (this.dc.bufferedAmount > this.maxBufferedAmount) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    this._sendMessage(message);
  }

  _sendMessage(message) {
    const data = JSON.stringify(message);
    this.dc.send(data);
    this.stats.messagesSent++;
    this.stats.bytesSent += data.length;
  }

  getStats() {
    return {
      ...this.stats,
      bufferedAmount: this.dc.bufferedAmount,
      readyState: this.dc.readyState
    };
  }
}

module.exports = DataChannelManager;