/**
 * Zero-Dependency MCP App Client Bridge (`@modelcontextprotocol/ext-apps` compatible)
 * Speaks JSON-RPC 2.0 over `window.parent.postMessage` when embedded inside
 * Antigravity 2.0 MCP App iframes.
 */
export class OrbitMcpAppClient {
  constructor(appInfo = { name: 'Orbit Usage', version: '1.0.0' }) {
    this.appInfo = appInfo;
    this.nextId = 1;
    this.pending = new Map();
    this.ontoolinput = null;
    this.ontoolresult = null;
    this.onhostcontextchanged = null;
    this.connected = false;
    this._onMessage = this._handleWindowMessage.bind(this);
  }

  _send(msg) {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
  }

  _request(method, params = {}, timeoutMs = 15_000) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP App request timed out: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this._send({
        jsonrpc: '2.0',
        id,
        method,
        params,
      });
    });
  }

  _handleWindowMessage(event) {
    const data = event?.data;
    if (!data || typeof data !== 'object' || data.jsonrpc !== '2.0') return;

    // Response to our outgoing request
    if (Object.prototype.hasOwnProperty.call(data, 'id') && !data.method) {
      const entry = this.pending.get(data.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pending.delete(data.id);
      if (data.error) {
        entry.reject(new Error(data.error.message || 'MCP host error'));
      } else {
        entry.resolve(data.result);
      }
      return;
    }

    // Incoming request from host (e.g. ping)
    if (data.method === 'ping' && data.id !== undefined) {
      this._send({ jsonrpc: '2.0', id: data.id, result: {} });
      return;
    }

    // Incoming notifications from host
    if (data.method === 'ui/notifications/tool-input') {
      if (this.ontoolinput) this.ontoolinput(data.params || {});
    } else if (data.method === 'ui/notifications/tool-result') {
      if (this.ontoolresult) this.ontoolresult(data.params || {});
    } else if (data.method === 'ui/notifications/host-context-changed') {
      if (this.onhostcontextchanged) this.onhostcontextchanged(data.params || {});
    }
  }

  async connect() {
    window.addEventListener('message', this._onMessage);
    try {
      const initResult = await this._request(
        'ui/initialize',
        {
          appInfo: this.appInfo,
          appCapabilities: {},
          protocolVersion: '2025-11-21',
        },
        4_000
      );
      this.connected = true;
      this._send({
        jsonrpc: '2.0',
        method: 'ui/notifications/initialized',
        params: {},
      });
      if (initResult?.hostContext && this.onhostcontextchanged) {
        this.onhostcontextchanged(initResult.hostContext);
      }
      return initResult;
    } catch {
      // Running standalone outside an MCP host iframe
      this.connected = false;
      return null;
    }
  }

  async callServerTool({ name, arguments: args = {} }) {
    return await this._request('tools/call', { name, arguments: args }, 25_000);
  }
}
