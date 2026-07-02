const path = require("path");
const { chromium } = require("playwright");

async function withPage(run) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    const fileUrl = `file://${path.join(__dirname, "..", "index.html")}`;
    await page.goto(fileUrl);
    await run(page);
  } finally {
    await browser.close();
  }
}

async function testInitialState() {
  await withPage(async (page) => {
    const state = await page.evaluate(() => window.SnakeGame.createGame(4).getState());

    if (state.phase !== "idle") {
      throw new Error(`Expected idle phase, got ${state.phase}`);
    }

    if (state.bestScore !== 4) {
      throw new Error(`Expected bestScore 4, got ${state.bestScore}`);
    }

    if (state.snake.length !== 3) {
      throw new Error(`Expected initial snake length 3, got ${state.snake.length}`);
    }
  });
}

async function testFoodNeverSpawnsOnSnake() {
  await withPage(async (page) => {
    const result = await page.evaluate(() => {
      const snake = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ];

      for (let i = 0; i < 100; i += 1) {
        const food = window.SnakeGame.getRandomFoodPosition(snake);
        if (!food) {
          return false;
        }

        if (snake.some((segment) => segment.x === food.x && segment.y === food.y)) {
          return false;
        }
      }

      return true;
    });

    if (!result) {
      throw new Error("Food spawned on the snake body");
    }
  });
}

async function testCollisionEndsGame() {
  await withPage(async (page) => {
    const outcome = await page.evaluate(() => {
      const game = window.SnakeGame.createGame(0);
      game.start();

      for (let i = 0; i < 40; i += 1) {
        const state = game.tick();
        if (state.phase === "gameover") {
          return state.phase;
        }
      }

      return game.getState().phase;
    });

    if (outcome !== "gameover") {
      throw new Error(`Expected wall collision to end the game, got ${outcome}`);
    }
  });
}

async function testRestartResetsScoreAndPhase() {
  await withPage(async (page) => {
    const result = await page.evaluate(() => {
      const game = window.SnakeGame.createGame(7);
      game.start();
      const beforeRestart = game.getState();
      const afterRestart = game.restart();

      return {
        beforePhase: beforeRestart.phase,
        phase: afterRestart.phase,
        score: afterRestart.score,
        bestScore: afterRestart.bestScore,
        snakeLength: afterRestart.snake.length
      };
    });

    if (result.beforePhase !== "running") {
      throw new Error(`Expected precondition running, got ${result.beforePhase}`);
    }

    if (result.phase !== "running") {
      throw new Error(`Expected restart to return running, got ${result.phase}`);
    }

    if (result.score !== 0) {
      throw new Error(`Expected score reset to 0, got ${result.score}`);
    }

    if (result.bestScore !== 7) {
      throw new Error(`Expected bestScore to persist at 7, got ${result.bestScore}`);
    }

    if (result.snakeLength !== 3) {
      throw new Error(`Expected snake length reset to 3, got ${result.snakeLength}`);
    }
  });
}

async function testTouchControlsStartAndPause() {
  await withPage(async (page) => {
    await page.click("#touchRight");
    await page.waitForTimeout(200);
    await page.click("#touchPause");

    const result = await page.evaluate(() => ({
      status: document.getElementById("statusText").textContent,
      overlayVisible: document.getElementById("overlay").classList.contains("visible"),
      head: window.SnakeGame.createGame(0).getState().snake[0]
    }));

    if (result.status !== "状态：已暂停") {
      throw new Error(`Expected paused status from touch controls, got ${result.status}`);
    }

    if (!result.overlayVisible) {
      throw new Error("Expected overlay visible after touch pause");
    }
  });
}

async function testAllDirectionsCanStartFromIdle() {
  await withPage(async (page) => {
    const result = await page.evaluate(() => {
      const directionKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

      return directionKeys.map((directionKey) => {
        const game = window.SnakeGame.createGame(0);
        game.queueDirection(directionKey);
        const stateAfterStart = game.getState();
        const stateAfterTick = game.tick();

        return {
          directionKey,
          phaseAfterStart: stateAfterStart.phase,
          phaseAfterTick: stateAfterTick.phase,
          head: stateAfterTick.snake[0],
          body: stateAfterTick.snake.slice(1)
        };
      });
    });

    for (const item of result) {
      if (item.phaseAfterStart !== "running") {
        throw new Error(`Expected ${item.directionKey} to start the game, got ${item.phaseAfterStart}`);
      }

      if (item.phaseAfterTick === "gameover") {
        throw new Error(`Expected ${item.directionKey} not to self-collide on first tick`);
      }
    }
  });
}

async function main() {
  const tests = [
    ["initial state", testInitialState],
    ["food spawn", testFoodNeverSpawnsOnSnake],
    ["collision", testCollisionEndsGame],
    ["restart", testRestartResetsScoreAndPhase],
    ["touch controls", testTouchControlsStartAndPause],
    ["idle start directions", testAllDirectionsCanStartFromIdle]
  ];

  for (const [name, testFn] of tests) {
    await testFn();
    process.stdout.write(`PASS ${name}\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
