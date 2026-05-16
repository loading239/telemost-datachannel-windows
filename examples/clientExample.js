/**
 * Пример: Клиент WebRTC DataChannel
 * 
 * Этот файл демонстрирует, как использовать Client класс
 * для установления соединения и отправки данных
 */

const Client = require('../src/client/Client');
const logger = require('../src/utils/logger');
const fs = require('fs');
const path = require('path');

async function main() {
  logger.info('=== WebRTC Client Example ===\n');

  // Инициализировать клиент
  const client = new Client({
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302'] },
      { urls: ['stun:stun1.l.google.com:19302'] }
    ]
  });

  try {
    // Инициализировать соединение
    await client.initialize();
    logger.info('Client initialized\n');

    // Создать DataChannel
    const dc = await client.createDataChannel('filetransfer');
    logger.info('DataChannel created\n');

    // Обработчики событий
    dc.on('open', () => {
      logger.info('✅ DataChannel is OPEN and ready for data transfer!');
      
      // Можно начинать отправку данных
      exampleSendData(dc);
    });

    dc.on('close', () => {
      logger.info('❌ DataChannel closed');
    });

    dc.on('error', (error) => {
      logger.error('DataChannel error:', error);
    });

    dc.on('transfer-start', (info) => {
      logger.info(`\n📥 Transfer started: ${info.id}`);
      logger.info(`   Total chunks: ${info.totalChunks}`);
      logger.info(`   Size: ${(info.size / 1024).toFixed(2)} KB`);
      logger.info(`   Metadata:`, info.metadata);
    });

    dc.on('chunk-received', (chunk) => {
      logger.info(`   ✓ Chunk ${chunk.seq + 1} received (${(chunk.progress * 100).toFixed(1)}%)`);
    });

    dc.on('transfer-complete', (result) => {
      logger.info(`\n✅ Transfer complete!`);
      logger.info(`   Size: ${(result.size / 1024).toFixed(2)} KB`);
      logger.info(`   Duration: ${result.duration}ms`);
      logger.info(`   Speed: ${result.speed}`);
      
      // Сохранить полученные данные
      const outputPath = path.join(__dirname, '../received_data.bin');
      fs.writeFileSync(outputPath, result.data);
      logger.info(`   Saved to: ${outputPath}`);
    });

    dc.on('data-sent', (info) => {
      logger.info(`\n✅ Data sent!`);
      logger.info(`   Chunks: ${info.chunks}`);
      logger.info(`   Size: ${(info.bytes / 1024).toFixed(2)} KB`);
    });

    // Получить offer для отправки серверу
    const offer = await client.createOffer();
    logger.info('\nOffer created:');
    logger.info(JSON.stringify(offer, null, 2));
    logger.info('\nSend this offer to the server and wait for answer...\n');

  } catch (error) {
    logger.error('Fatal error:', error);
    process.exit(1);
  }
}

// Пример отправки данных
async function exampleSendData(dc) {
  try {
    // Пример 1: Отправить текстовые данные
    logger.info('\n📤 Example 1: Sending text data...');
    const textData = Buffer.from('Hello, Telemost DataChannel! 🚀', 'utf-8');
    await dc.sendData(textData, 'text-message', { type: 'text' });

    // Пример 2: Отправить большой объем данных
    logger.info('\n📤 Example 2: Sending 100 KB of data...');
    const largeData = Buffer.alloc(1024 * 100);
    largeData.fill(0x41); // Заполнить символами 'A'
    await dc.sendData(largeData, 'large-data', { size: '100KB' });

    // Пример 3: Отправить случайные данные
    logger.info('\n📤 Example 3: Sending random data...');
    const randomData = Buffer.alloc(1024 * 50);
    for (let i = 0; i < randomData.length; i++) {
      randomData[i] = Math.floor(Math.random() * 256);
    }
    await dc.sendData(randomData, 'random-data', { type: 'random' });

    // Получить статистику
    logger.info('\n📊 DataChannel Stats:');
    const stats = dc.getStats();
    logger.info(JSON.stringify(stats, null, 2));

  } catch (error) {
    logger.error('Error sending data:', error);
  }
}

// Функция для обработки answer от сервера
async function handleAnswer(client, answerObject) {
  try {
    await client.handleAnswer(answerObject);
    logger.info('Answer processed successfully');
  } catch (error) {
    logger.error('Error handling answer:', error);
  }
}

// Функция для добавления ICE кандидата
async function addIceCandidate(client, candidate) {
  try {
    await client.addIceCandidate(candidate);
    logger.info('ICE candidate added');
  } catch (error) {
    logger.error('Error adding ICE candidate:', error);
  }
}

// Запустить пример
if (require.main === module) {
  main().catch(logger.error);
}

// Экспортировать функции
module.exports = {
  main,
  exampleSendData,
  handleAnswer,
  addIceCandidate
};