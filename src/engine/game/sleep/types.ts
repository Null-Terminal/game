export interface GameSleepOptions {
  // Интервал проверки засыпания в миллисекундах
  sleepCheckInterval?: number;

  // Интервал проверки пробуждения в миллисекундах
  wakeCheckInterval?: number;

  // Доля расстояния засыпания, при которой объект просыпается
  wakeDistanceFactor?: number;

  // Запас от края экрана для немедленного пробуждения, в экранах
  immediateWakeDistanceScreens?: number;

  // Лимит пробуждений за кадр, ближние объекты могут его превысить
  wakeBatchSize?: number;
}
