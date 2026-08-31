import { Cluster, Redis } from 'ioredis';

import RedisClientState, { DEFAULT_CLUSTER_PREFIX } from '../src/RedisClientState';

jest.mock('ioredis', () => {
  const mockOn = jest.fn();
  return {
    Redis: jest.fn().mockImplementation(() => ({ on: mockOn, quit: jest.fn() })),
    Cluster: jest.fn().mockImplementation(() => ({ on: mockOn, quit: jest.fn() })),
  };
});

const MockRedis = Redis as unknown as jest.Mock;
const MockCluster = Cluster as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('RedisClientState forceClusterMode', () => {
  it('builds a Cluster client seeded from redisOpts and applies the hash-tag prefix', () => {
    const state = new RedisClientState({
      forceClusterMode: true,
      redisOpts: { host: 'memorydb-endpoint', port: 6380, username: 'ld-user' },
      prefix: 'app1',
    });

    expect(MockCluster).toHaveBeenCalledTimes(1);
    expect(MockRedis).not.toHaveBeenCalled();
    const [nodes, clusterOptions] = MockCluster.mock.calls[0];
    expect(nodes).toEqual([{ host: 'memorydb-endpoint', port: 6380 }]);
    expect(clusterOptions.redisOptions).toEqual({ username: 'ld-user' });

    expect(state.prefixedKey('features')).toBe(`${DEFAULT_CLUSTER_PREFIX}app1:features`);
  });

  it('does not double-tag a prefix that already has a hash tag', () => {
    const state = new RedisClientState({
      forceClusterMode: true,
      redisOpts: { host: 'memorydb-endpoint' },
      prefix: '{tenant}app1',
    });

    expect(state.prefixedKey('features')).toBe('{tenant}app1:features');
  });

  it('builds a single-node client and applies no hash tag without forceClusterMode', () => {
    const state = new RedisClientState({ redisOpts: { host: 'redis-host' }, prefix: 'app1' });

    expect(MockRedis).toHaveBeenCalledTimes(1);
    expect(MockCluster).not.toHaveBeenCalled();
    expect(state.prefixedKey('features')).toBe('app1:features');
  });

  it('leaves an externally supplied client untouched even with forceClusterMode set', () => {
    const externalClient = { on: jest.fn(), quit: jest.fn() };
    const state = new RedisClientState({
      forceClusterMode: true,
      client: externalClient as never,
      prefix: 'app1',
    });

    expect(MockRedis).not.toHaveBeenCalled();
    expect(MockCluster).not.toHaveBeenCalled();
    expect(state.getClient()).toBe(externalClient);
    // forceClusterMode still controls prefix tagging independent of who owns the client.
    expect(state.prefixedKey('features')).toBe(`${DEFAULT_CLUSTER_PREFIX}app1:features`);
  });

  it('preserves the seed hostname unresolved for TLS SNI validation', () => {
    const state = new RedisClientState({
      forceClusterMode: true,
      redisOpts: { host: 'memorydb-endpoint' },
    });

    expect(state.getClient()).toBeDefined();
    const [, clusterOptions] = MockCluster.mock.calls[0];
    const dnsCallback = jest.fn();
    clusterOptions.dnsLookup('memorydb-endpoint', dnsCallback);
    expect(dnsCallback).toHaveBeenCalledWith(null, 'memorydb-endpoint');
  });
});
