const Server = require('./server/Server');
const logger = require('./utils/logger');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const server = new Server();

logger.info('=== Telemost DataChannel Server (Standalone) ===');
logger.info('Commands:');
logger.info('  help - Show this help message');
logger.info('  peers - List all connected peers');
logger.info('  stats <peerId> - Get peer statistics');
logger.info('  close - Shutdown server\n');

// Event listeners
server.on('ice-candidate', (data) => {
  logger.info(`ICE candidate from ${data.peerId}:`, data.candidate);
});

server.on('datachannel-open', (data) => {
  logger.info(`DataChannel opened for ${data.peerId}`);
});

server.on('peer-removed', (data) => {
  logger.info(`Peer removed: ${data.peerId}`);
});

function promptCommand() {
  rl.question('> ', async (command) => {
    const [cmd, ...args] = command.split(' ');

    switch (cmd.toLowerCase()) {
      case 'help':
        logger.info('Available commands:');
        logger.info('  peers - List all connected peers');
        logger.info('  stats <peerId> - Get peer statistics');
        logger.info('  help - Show this help message');
        logger.info('  close - Shutdown server');
        break;

      case 'peers':
        const peers = server.getAllPeers();
        if (peers.length === 0) {
          logger.info('No connected peers');
        } else {
          logger.info(`Connected peers (${peers.length}):`);
          peers.forEach(peerId => {
            const dcManager = server.getDataChannel(peerId);
            const status = dcManager ? 'with DataChannel' : 'no DataChannel';
            logger.info(`  - ${peerId} (${status})`);
          });
        }
        break;

      case 'stats':
        if (args.length === 0) {
          logger.warn('Usage: stats <peerId>');
        } else {
          const peerId = args[0];
          const dcManager = server.getDataChannel(peerId);
          if (dcManager) {
            const stats = dcManager.getStats();
            logger.info(`Stats for ${peerId}:`, JSON.stringify(stats, null, 2));
          } else {
            logger.warn(`Peer ${peerId} not found or no DataChannel`);
          }
        }
        break;

      case 'close':
        logger.info('Shutting down...');
        rl.close();
        process.exit(0);
        break;

      default:
        if (cmd) {
          logger.warn(`Unknown command: ${cmd}`);
        }
    }

    promptCommand();
  });
}

promptCommand();