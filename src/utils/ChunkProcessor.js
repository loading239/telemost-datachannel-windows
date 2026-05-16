class ChunkProcessor {
  constructor(chunkSize = 8192) {
    this.chunkSize = chunkSize;
  }

  splitIntoChunks(data, customChunkSize = null) {
    const size = customChunkSize || this.chunkSize;
    const chunks = [];

    if (typeof data === 'string') {
      data = Buffer.from(data, 'utf-8');
    } else if (!Buffer.isBuffer(data)) {
      data = Buffer.from(data);
    }

    for (let offset = 0; offset < data.length; offset += size) {
      const chunk = data.slice(offset, Math.min(offset + size, data.length));
      chunks.push(chunk);
    }

    return chunks;
  }

  assembleChunks(chunks) {
    return Buffer.concat(chunks);
  }

  getChunkCount(dataSize, customChunkSize = null) {
    const size = customChunkSize || this.chunkSize;
    return Math.ceil(dataSize / size);
  }
}

module.exports = ChunkProcessor;