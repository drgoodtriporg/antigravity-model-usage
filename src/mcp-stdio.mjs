import readline from 'node:readline';

/**
 * Zero-Dependency MCP JSON-RPC 2.0 Stdio Server
 * Implements Model Context Protocol 2024-11-05 / 2025-03-26 over newline-delimited
 * JSON-RPC 2.0 on stdin/stdout without external dependencies.
 */
export class McpStdioServer {
  constructor(serverInfo, capabilities = { tools: {}, resources: {} }) {
    this.serverInfo = serverInfo;
    this.capabilities = capabilities;
    this.handlers = new Map();
  }

  setMethodHandler(method, fn) {
    this.handlers.set(method, fn);
  }

  send(obj) {
    process.stdout.write(`${JSON.stringify(obj)}\n`);
  }

  async handleMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;

    const isRequest = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    const method = msg.method;

    if (!method) return;

    if (method === 'initialize') {
      const clientProto = msg.params?.protocolVersion || '2024-11-05';
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            protocolVersion: clientProto,
            capabilities: this.capabilities,
            serverInfo: this.serverInfo,
          },
        });
      }
      return;
    }

    if (method === 'ping') {
      if (isRequest) {
        this.send({ jsonrpc: '2.0', id: msg.id, result: {} });
      }
      return;
    }

    if (method.startsWith('notifications/')) {
      const h = this.handlers.get(method);
      if (h) {
        try {
          await h(msg.params || {});
        } catch {
          // Ignore notification handler errors
        }
      }
      return;
    }

    const handler = this.handlers.get(method);
    if (!handler) {
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: -32601,
            message: `Method not found: ${method}`,
          },
        });
      }
      return;
    }

    try {
      const result = await handler(msg.params || {});
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          result: result ?? {},
        });
      }
    } catch (err) {
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: -32603,
            message: err?.message || 'Internal MCP server error',
          },
        });
      }
    }
  }

  start() {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        crlfDelay: Infinity,
      });

      const pending = new Set();
      let stdinClosed = false;

      const maybeFinish = () => {
        if (stdinClosed && pending.size === 0) {
          resolve();
        }
      };

      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('{')) return;
        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          return;
        }
        const p = this.handleMessage(parsed).finally(() => {
          pending.delete(p);
          maybeFinish();
        });
        pending.add(p);
      });

      rl.on('close', () => {
        stdinClosed = true;
        maybeFinish();
      });
    });
  }
}
