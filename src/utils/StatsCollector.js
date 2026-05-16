const logger = require('./logger');

class StatsCollector {
  constructor() {
    this.stats = new Map();
    this.intervals = new Map();
  }

  startMonitoring(peerId, peerConnection, interval = 1000) {
    if (this.intervals.has(peerId)) {
      return;
    }

    const statsInterval = setInterval(async () => {
      try {
        const stats = await peerConnection.getStats();
        const report = this._processStats(stats);
        this.stats.set(peerId, report);
        logger.info(`[${peerId}] Stats:`, JSON.stringify(report, null, 2));
      } catch (error) {
        logger.error(`Error collecting stats for ${peerId}:`, error);
      }
    }, interval);

    this.intervals.set(peerId, statsInterval);
  }

  stopMonitoring(peerId) {
    const interval = this.intervals.get(peerId);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(peerId);
    }
  }

  _processStats(stats) {
    const report = {
      inbound: {},
      outbound: {},
      connection: {},
      timestamp: new Date().toISOString()
    };

    stats.forEach(stat => {
      if (stat.type === 'inbound-rtp') {
        report.inbound = {
          bytesReceived: stat.bytesReceived,
          packetsReceived: stat.packetsReceived,
          packetsLost: stat.packetsLost,
          jitter: stat.jitter
        };
      } else if (stat.type === 'outbound-rtp') {
        report.outbound = {
          bytesSent: stat.bytesSent,
          packetsSent: stat.packetsSent,
          qualityLimitation: stat.qualityLimitation
        };
      } else if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
        report.connection = {
          currentRoundTripTime: stat.currentRoundTripTime,
          availableOutgoingBitrate: stat.availableOutgoingBitrate,
          availableIncomingBitrate: stat.availableIncomingBitrate
        };
      }
    });

    return report;
  }

  getStats(peerId) {
    return this.stats.get(peerId);
  }

  getAllStats() {
    return Object.fromEntries(this.stats);
  }

  clear() {
    this.intervals.forEach((interval) => clearInterval(interval));
    this.intervals.clear();
    this.stats.clear();
  }
}

module.exports = StatsCollector;