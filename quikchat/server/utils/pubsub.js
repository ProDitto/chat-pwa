import Redis from 'redis';

const redis = Redis.createClient({ url: process.env.REDIS_URL });
redis.connect();

export async function publishMessage(channel, data) {
  try {
    await redis.publish(channel, JSON.stringify(data));
  } catch (error) {
    console.error('Failed to publish message:', error);
  }
}

export async function subscribeToChannel(channel, callback) {
  const subscriber = redis.duplicate();
  await subscriber.connect();
  await subscriber.subscribe(channel, callback);
  return subscriber;
}