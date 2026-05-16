const Client = require('./client/Client');
const logger = require('./utils/logger');
const fs = require('fs');
const path = require('path');

async function main() {
  logger.info('=== Telemost DataChannel Client ===\n');

  // Initialize client
  const client = new Client();
  await client.initialize();

  // Create data channel
  const dc = await client.createDataChannel('filetransfer');

  // Listen for events
  dc.on('open', () => {
    logger.info('DataChannel is ready!');
  });

  dc.on('transfer-start', (info) => {
    logger.info(`Transfer started: ${info.id}`);
    logger.info(`  Total chunks: ${info.totalChunks}`);
    logger.info(`  Size: ${(info.size / 1024).toFixed(2)} KB`);
  });

  dc.on('chunk-received', (chunk) => {
    const progress = (chunk.seq + 1);
    logger.info(`  Chunk ${chunk.seq + 1} received (progress: ${progress})`);
  });

  dc.on('transfer-complete', (result) => {
    logger.info(`Transfer complete: ${result.id}`);
    logger.info(`  Size: ${(result.size / 1024).toFixed(2)} KB`);
    logger.info(`  Duration: ${result.duration}ms`);
    logger.info(`  Speed: ${result.speed}`);
  });

  dc.on('data-sent', (info) => {
    logger.info(`Data sent: ${info.chunks} chunks (${(info.bytes / 1024).toFixed(2)} KB)`);
  });

  dc.on('error', (error) => {
    logger.error('DataChannel error:', error);
  });

  // Example: Send test data
  setTimeout(async () => {
    try {
      const testData = Buffer.alloc(1024 * 100); // 100 KB test data
      testData.fill(0);
      
      logger.info('\nSending 100 KB test data...');
      await dc.sendData(testData, 'test-file-001', { name: 'test.bin' });
    } catch (error) {
      logger.error('Error sending data:', error);
    }
  }, 1000);
}

main().catch(error => {
  logger.error('Fatal error:', error);
  process.exit(1);
});