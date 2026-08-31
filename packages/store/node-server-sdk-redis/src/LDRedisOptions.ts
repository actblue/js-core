import { Cluster, Redis, RedisOptions } from 'ioredis';

/**
 * The standard options supported for the LaunchDarkly Redis integration.
 */
export default interface LDRedisOptions {
  /**
   * Optional configuration parameters to be passed to the `redis` package that handles communication
   * with the Redis server.
   *
   * This includes properties such as `host` and `port`. For more details, see:
   * https://github.com/luin/ioredis
   *
   * If you leave this property empty, the default is to connect to `localhost:6379`.
   */
  redisOpts?: RedisOptions;

  /**
   * A string that will be prepended to all Redis keys used by the SDK.
   */
  prefix?: string;

  /**
   * Set this property if you already have a Redis client instance that you wish to reuse. In this
   * case, `redisOpts` will be ignored.
   */
  client?: Redis | Cluster;

  /**
   * Set this when the store is a Redis Cluster deployment, such as AWS MemoryDB or ElastiCache
   * (cluster mode enabled). Setting it to `true` applies the `DEFAULT_CLUSTER_PREFIX` hash tag
   * (see that export) so the integration's multi-key operations stay within a single hash slot --
   * this always applies, whether or not `client` is set.
   *
   * If `client` is not set, this also builds a cluster client seeded from `redisOpts`'s
   * `host`/`port`, since cluster mode can't otherwise be inferred from a single address the way
   * it can from a list of addresses. If `client` is set, that client is used as-is and only the
   * prefix tagging above applies -- build it as a cluster client yourself if needed.
   */
  forceClusterMode?: boolean;

  /**
   * The amount of time, in seconds, that recently read or updated items should remain in an
   * in-memory cache. If it is zero, there will be no in-memory caching. The default TTL will be
   * 30 seconds if one is not set.
   *
   * This parameter applies only to RedisFeatureStore. It is ignored for RedisBigSegmentStore.
   * Caching for RedisBigSegmentStore is configured separately, in the SDK's
   * `LDBigSegmentsOptions` type, since it is independent of what database implementation is used.
   */
  cacheTTL?: number;
}
