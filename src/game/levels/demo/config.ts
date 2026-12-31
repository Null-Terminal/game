export const demoConfig = {
  playerSpawn: { x: 100, y: 230 },
  groundY: 225,

  scaffolding: {
    x: 2730,
    frameTiles: 11,

    planks: {
      // Смещение первой доски от верхнего левого угла яруса
      offsetX: 290,
      offsetY: 18,
      count: 6,
      spacing: 250,
      fallAfterSeconds: 0.35,

      // Номера хрупких досок по ярусам, начиная с нуля
      fragileColumnsByTier: [[2, 4], [3, 5], [1, 4], [2, 5]]
    }
  }
};
