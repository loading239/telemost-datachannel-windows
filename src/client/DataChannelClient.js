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

class DataChannelClient extends EventEmitter {
  constructor(dataChannel) {
    super();
    this.dc = dataChannel;
    this.chunkProcessor = new ChunkProcessor();
    this.logger = logger;
    this.receivedChunks = new Map();
    this.maxRetries = 3;
    this.retryDelay = 1000;
    this.stats = {
      messagesSent: 0,
      messagesReceived: 0,
      bytesSent: 0,
      bytesReceived: 0,
      errors: 0,
      startTime: Date.now()
    };

    this._setupEventHandlers();
  }

  _setupEventHandlers() {
    this.dc.onopen = () => {
      this.logger.info('DataChannel opened');
      this.emit('open');
    };

    this.dc.onclose = () => {
      this.logger.info('DataChannel closed');
      this.emit('close');
    };

    this.dc.onerror = (error) => {
      this.logger.error('DataChannel error:', error);
      this.stats.errors++;
      this.emit('error', error);
    };

    this.dc.onmessage = (event) => {
      this.handleMessage(event.data);
    };
  }

  async sendData(fileData, fileId = null, metadata = {}, retries = 0) {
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

      // Send chunks with adaptive speed control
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

      this.logger.info(`Sent ${chunks.length} chunks (${fileData.length} bytes)`);
      this.emit('data-sent', { id, chunks: chunks.length, bytes: fileData.length });
    } catch (error) {
      this.logger.error('Error sending data:', error);
      this.stats.errors++;

      if (retries < this.maxRetries) {
        this.logger.info(`Retrying... (attempt ${retries + 1}/${this.maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, this.retryDelay));
        return this.sendData(fileData, fileId, metadata, retries + 1);
      }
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
        case MESSAGE_TYPES.ERROR:
          this._handleError(message);
          break;
        default:
          this.logger.warn(`Unknown message type: ${message.type}`);
      }
    } catch (error) {
      this.logger.error('Error handling message:', error);
      this.stats.errors++;
    }
  }

  _handleHeader(header) {
    this.receivedChunks.set(header.id, {
      chunks: new Map(),
      totalChunks: header.totalChunks,
      size: header.size,
      metadata: header.metadata,
      startTime: Date.now()
    });
    this.emit('transfer-start', header);
  }

  _handleChunk(chunk) {
    const transfer = this.receivedChunks.get(chunk.id);
    if (transfer) {
      transfer.chunks.set(chunk.seq, Buffer.from(chunk.data, 'base64'));
      this.emit('chunk-received', {
        id: chunk.id,
        seq: chunk.seq,
        progress: transfer.chunks.size / transfer.totalChunks
      });
    }
  }

  _handleEnd(end) {
    const transfer = this.receivedChunks.get(end.id);
    if (transfer && transfer.chunks.size === transfer.totalChunks) {
      const chunks = Array.from({ length: transfer.totalChunks }, (_, i) => transfer.chunks.get(i));
      const completeData = Buffer.concat(chunks);
      const duration = Date.now() - transfer.startTime;
      const speed = (completeData.length / 1024) / (duration / 1000);

      this.emit('transfer-complete', {
        id: end.id,
        size: completeData.length,
        duration,
        speed: `${speed.toFixed(2)} KB/s`,
        data: completeData
      });

      this.receivedChunks.delete(end.id);
    }
  }

  _handleError(error) {
    this.logger.error('Remote error:', error.message);
    this.stats.errors++;
    this.emit('remote-error', error);
  }

  async _sendMessageWithBackpressure(message) {
    const maxBuffered = 16 * 1024;
    while (this.dc.bufferedAmount > maxBuffered) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    this._sendMessage(message);
  }

  _sendMessage(message) {
    if (this.dc.readyState === 'open') {
      const data = JSON.stringify(message);
      this.dc.send(data);
      this.stats.messagesSent++;
      this.stats.bytesSent += data.length;
    }
  }

  getStats() {
    const elapsed = (Date.now() - this.stats.startTime) / 1000;
    return {
      ...this.stats,
      elapsed,
      avgBandwidth: this.stats.bytesSent > 0 ? `${(this.stats.bytesSent / 1024 / elapsed).toFixed(2)} KB/s` : 'N/A',
      bufferedAmount: this.dc.bufferedAmount,
      readyState: this.dc.readyState
    };
  }

  close() {
    if (this.dc) {
      this.dc.close();
    }
  }
}

module.exports = DataChannelClient;