import { Cluster, Redis } from 'ioredis';

import { LDLogger } from '@launchdarkly/node-server-sdk';

import LDRedisOptions from './LDRedisOptions';

const DEFAULT_PREFIX = 'launchdarkly';

/**
 * An additional string of "{ld}." that is added before the configured prefix (or
 * DEFAULT_PREFIX) when `forceClusterMode` is set, if the prefix doesn't already include curly
 * braces.
 *
 * For instance, if you set the prefix to "app1" without cluster mode, all keys will start with
 * "app1:", but with cluster mode they will start with "{ld}.app1:". If you set the prefix to
 * "{xyz}app1", the keys will start with "{xyz}app1:" regardless of cluster mode.
 *
 * In a Redis Cluster, keys that begin with the same string in curly braces are grouped into one
 * hash slot, which allows operations across those keys to be atomic -- something this
 * integration relies on. Outside of cluster mode, curly braces have no special meaning and are
 * treated like any other key characters.
 */
export const DEFAULT_CLUSTER_PREFIX = '{ld}.';

/**
 * Class for managing the state of a redis connection.
 *
 * Used for the redis persistent store as well as the redis big segment store.
 *
 * @internal
 */
export default class RedisClientState {
  private _connected: boolean = false;

  private _attempt: number = 0;

  private _initialConnection: boolean = true;

  private readonly _client: Redis | Cluster;

  private readonly _owned: boolean;

  private readonly _basePrefix: string;

  /**
   * Construct a state with the given client.
   *
   * @param client The client for which state is being tracked.
   * @param owned Is this client owned by the store integration, or was it
   * provided externally.
   */
  constructor(
    options?: LDRedisOptions,
    private readonly _logger?: LDLogger,
  ) {
    if (options?.client) {
      this._client = options.client;
      this._owned = false;
    } else if (options?.forceClusterMode) {
      const { host = '127.0.0.1', port = 6379, ...redisOptions } = options?.redisOpts ?? {};
      this._client = new Cluster([{ host, port }], {
        redisOptions,
        // Keep the seed hostname unresolved so TLS handshakes use it for SNI/certificate
        // validation -- needed for managed cluster endpoints (e.g. AWS MemoryDB) that present
        // per-node certificates rather than one for the seed address.
        dnsLookup: (address, callback) => callback(null, address),
      });
      this._owned = true;
    } else if (options?.redisOpts) {
      this._client = new Redis(options.redisOpts);
      this._owned = true;
    } else {
      this._client = new Redis();
      this._owned = true;
    }

    let basePrefix = options?.prefix || DEFAULT_PREFIX;
    if (options?.forceClusterMode && !basePrefix.includes('{')) {
      basePrefix = DEFAULT_CLUSTER_PREFIX + basePrefix;
    }
    this._basePrefix = basePrefix;

    // If the client is not owned, then it should already be connected.
    this._connected = !this._owned;
    // We don't want to log a message on the first connection, only when reconnecting.
    this._initialConnection = !this._connected;

    const { _client: client } = this;

    client.on('error', (err) => {
      _logger?.error(`Redis error - ${err}`);
    });

    client.on('reconnecting', (delay: number) => {
      this._attempt += 1;
      _logger?.info(
        `Attempting to reconnect to redis (attempt # ${this._attempt}, delay: ${delay}ms)`,
      );
    });

    client.on('connect', () => {
      this._attempt = 0;

      if (!this._initialConnection) {
        this?._logger?.warn('Reconnecting to Redis');
      }

      this._initialConnection = false;
      this._connected = true;
    });

    client.on('end', () => {
      this._connected = false;
    });
  }

  /**
   * Get the connection state.
   *
   * @returns True if currently connected.
   */
  isConnected(): boolean {
    return this._connected;
  }

  /**
   * Get is the client is using its initial connection.
   *
   * @returns True if using the initial connection.
   */
  isInitialConnection(): boolean {
    return this._initialConnection;
  }

  /**
   * Get the redis client.
   *
   * @returns The redis client.
   */
  getClient(): Redis | Cluster {
    return this._client;
  }

  /**
   * If the client is owned, then this will 'quit' the client.
   */
  close() {
    if (this._owned) {
      this._client.quit().catch((err) => {
        // Not any action that can be taken for an error on quit.
        this._logger?.debug('Error closing ioredis client:', err);
      });
    }
  }

  /**
   * Get a key with prefix prepended.
   * @param key The key to prefix.
   * @returns The prefixed key.
   */
  prefixedKey(key: string): string {
    return `${this._basePrefix}:${key}`;
  }
}
