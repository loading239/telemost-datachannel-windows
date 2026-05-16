/**
 * Пример: Запуск сервера WebRTC DataChannel
 * 
 * Этот файл демонстрирует, как использовать Server класс
 * для управления WebRTC соединениями и DataChannels
 */

const Server = require('../src/server/Server');
const logger = require('../src/utils/logger');

// Инициализировать сервер
const server = new Server({
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302'] },
    { urls: ['stun:stun1.l.google.com:19302'] },
    { urls: ['stun:stun2.l.google.com:19302'] }
  ]
});

logger.info('=== WebRTC Server Example ===\n');

// Обработка ICE кандидатов
server.on('ice-candidate', (data) => {
  logger.info(`[${data.peerId}] ICE candidate:`, data.candidate);
});

// Обработка открытия DataChannel
server.on('datachannel-open', (data) => {
  logger.info(`[${data.peerId}] DataChannel opened!`);
  
  // Отправить приветственное сообщение
  const dcManager = server.getDataChannel(data.peerId);
  if (dcManager) {
    dcManager.sendData(Buffer.from('Welcome to Telemost DataChannel!'));
  }
});

// Обработка удаления пира
server.on('peer-removed', (data) => {
  logger.info(`[${data.peerId}] Peer disconnected`);
});

// Пример: Обработка Offer от клиента
async function handleClientOffer(peerId, offer) {
  try {
    const answer = await server.handleOffer(peerId, offer);
    logger.info(`[${peerId}] Answer created`);
    return answer;
  } catch (error) {
    logger.error(`[${peerId}] Error handling offer:`, error);
  }
}

// Пример: Обработка ICE ка��дидатов
async function handleIceCandidate(peerId, candidate) {
  try {
    await server.addIceCandidate(peerId, candidate);
    logger.info(`[${peerId}] ICE candidate added`);
  } catch (error) {
    logger.error(`[${peerId}] Error adding ICE candidate:`, error);
  }
}

// Пример: Отправить данные пиру
async function sendDataToPeer(peerId, data) {
  const dcManager = server.getDataChannel(peerId);
  if (!dcManager) {
    logger.warn(`[${peerId}] DataChannel not available`);
    return;
  }

  try {
    await dcManager.sendData(data, `file-${Date.now()}`, {
      name: 'example.bin',
      timestamp: new Date().toISOString()
    });
    logger.info(`[${peerId}] Data sent successfully`);
  } catch (error) {
    logger.error(`[${peerId}] Error sending data:`, error);
  }
}

// Пример использования
logger.info('\nExamples:');
logger.info('1. await handleClientOffer("peer-1", offerObject)');
logger.info('2. await handleIceCandidate("peer-1", candidateObject)');
logger.info('3. await sendDataToPeer("peer-1", Buffer.from("data"))');
logger.info('4. server.getAllPeers() - получить список пиров');
logger.info('5. server.getDataChannel("peer-1").getStats() - статистика\n');

// Экспортировать функции
module.exports = {
  server,
  handleClientOffer,
  handleIceCandidate,
  sendDataToPeer
};