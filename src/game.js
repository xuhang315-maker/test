(function () {
  const BOARD_SIZE = 20;
  const CELL_SIZE = 25;
  const BASE_TICK_MS = 160;
  const MIN_TICK_MS = 80;
  const SPEED_STEP_MS = 8;
  const BEST_SCORE_KEY = "snake-best-score";

  const DIRECTIONS = {
    ArrowUp: { x: 0, y: -1, opposite: "ArrowDown" },
    ArrowDown: { x: 0, y: 1, opposite: "ArrowUp" },
    ArrowLeft: { x: -1, y: 0, opposite: "ArrowRight" },
    ArrowRight: { x: 1, y: 0, opposite: "ArrowLeft" }
  };

  function createInitialSnake(directionKey) {
    const initialDirection = DIRECTIONS[directionKey] ? directionKey : "ArrowRight";
    const vector = DIRECTIONS[initialDirection];
    const head = { x: 10, y: 10 };

    return [
      head,
      { x: head.x - vector.x, y: head.y - vector.y },
      { x: head.x - vector.x * 2, y: head.y - vector.y * 2 }
    ];
  }

  function getRandomFoodPosition(snake) {
    const occupied = new Set(snake.map((segment) => `${segment.x},${segment.y}`));
    const available = [];

    for (let y = 0; y < BOARD_SIZE; y += 1) {
      for (let x = 0; x < BOARD_SIZE; x += 1) {
        const key = `${x},${y}`;
        if (!occupied.has(key)) {
          available.push({ x, y });
        }
      }
    }

    if (available.length === 0) {
      return null;
    }

    return available[Math.floor(Math.random() * available.length)];
  }

  function createInitialState(bestScore, directionKey) {
    const initialDirection = DIRECTIONS[directionKey] ? directionKey : "ArrowRight";
    const snake = createInitialSnake(initialDirection);

    return {
      snake,
      directionKey: initialDirection,
      pendingDirectionKey: initialDirection,
      food: getRandomFoodPosition(snake),
      score: 0,
      bestScore,
      phase: "idle",
      message: "按开始游戏进入第一局。",
      tickMs: BASE_TICK_MS,
      hasWon: false
    };
  }

  function isCellOnSnake(cell, snake, ignoreTail) {
    const compareLength = ignoreTail ? snake.length - 1 : snake.length;
    for (let index = 0; index < compareLength; index += 1) {
      if (snake[index].x === cell.x && snake[index].y === cell.y) {
        return true;
      }
    }
    return false;
  }

  function computeNextState(state) {
    if (state.phase !== "running") {
      return state;
    }

    const nextDirectionKey = state.pendingDirectionKey;
    const vector = DIRECTIONS[nextDirectionKey];
    const head = state.snake[0];
    const nextHead = { x: head.x + vector.x, y: head.y + vector.y };

    const hitsWall =
      nextHead.x < 0 ||
      nextHead.x >= BOARD_SIZE ||
      nextHead.y < 0 ||
      nextHead.y >= BOARD_SIZE;

    if (hitsWall) {
      return {
        ...state,
        phase: "gameover",
        message: "撞墙了，按重新开始再来一局。"
      };
    }

    const willEat = Boolean(state.food) && nextHead.x === state.food.x && nextHead.y === state.food.y;
    const hitsSelf = isCellOnSnake(nextHead, state.snake, !willEat);

    if (hitsSelf) {
      return {
        ...state,
        phase: "gameover",
        message: "撞到自己了，按重新开始继续。"
      };
    }

    const nextSnake = [nextHead].concat(state.snake);
    let nextScore = state.score;
    let nextFood = state.food;
    let nextTickMs = state.tickMs;
    let nextHasWon = false;

    if (willEat) {
      nextScore += 1;
      nextTickMs = Math.max(MIN_TICK_MS, BASE_TICK_MS - nextScore * SPEED_STEP_MS);
      nextFood = getRandomFoodPosition(nextSnake);
      nextHasWon = nextFood === null;
    } else {
      nextSnake.pop();
    }

    if (nextHasWon) {
      return {
        ...state,
        snake: nextSnake,
        directionKey: nextDirectionKey,
        pendingDirectionKey: nextDirectionKey,
        food: null,
        score: nextScore,
        bestScore: Math.max(state.bestScore, nextScore),
        tickMs: nextTickMs,
        phase: "won",
        hasWon: true,
        message: "棋盘吃满了，按重新开始再玩一局。"
      };
    }

    return {
      ...state,
      snake: nextSnake,
      directionKey: nextDirectionKey,
      pendingDirectionKey: nextDirectionKey,
      food: nextFood,
      score: nextScore,
      bestScore: Math.max(state.bestScore, nextScore),
      tickMs: nextTickMs,
      message: "游戏进行中。"
    };
  }

  function createGame(initialBestScore) {
    let state = createInitialState(initialBestScore);

    return {
      getState() {
        return state;
      },
      start() {
        if (state.phase === "idle" || state.phase === "gameover" || state.phase === "won") {
          state = {
            ...createInitialState(state.bestScore),
            phase: "running",
            message: "游戏开始，祝你这局顺手。"
          };
          return state;
        }

        if (state.phase === "paused") {
          state = {
            ...state,
            phase: "running",
            message: "继续游戏。"
          };
        }

        return state;
      },
      pause() {
        if (state.phase === "running") {
          state = {
            ...state,
            phase: "paused",
            message: "游戏已暂停。"
          };
        } else if (state.phase === "paused") {
          state = {
            ...state,
            phase: "running",
            message: "继续游戏。"
          };
        }

        return state;
      },
      restart() {
        state = {
          ...createInitialState(state.bestScore),
          phase: "running",
          message: "新的一局开始了。"
        };
        return state;
      },
      queueDirection(directionKey) {
        const direction = DIRECTIONS[directionKey];
        if (!direction) {
          return state;
        }

        if (state.phase === "idle") {
          state = {
            ...createInitialState(state.bestScore, directionKey),
            phase: "running",
            directionKey,
            pendingDirectionKey: directionKey,
            message: "游戏开始，祝你这局顺手。"
          };
          return state;
        }

        if (state.phase !== "running") {
          return state;
        }

        if (directionKey === state.directionKey) {
          return state;
        }

        const currentDirection = DIRECTIONS[state.directionKey];
        if (currentDirection && currentDirection.opposite === directionKey) {
          return state;
        }

        state = {
          ...state,
          pendingDirectionKey: directionKey
        };
        return state;
      },
      tick() {
        state = computeNextState(state);
        return state;
      }
    };
  }

  function getStoredBestScore() {
    try {
      const raw = window.localStorage.getItem(BEST_SCORE_KEY);
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch (error) {
      return 0;
    }
  }

  function storeBestScore(bestScore) {
    try {
      window.localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
    } catch (error) {
      // Ignore storage failures and keep the game playable.
    }
  }

  function drawBoard(ctx, state) {
    ctx.clearRect(0, 0, BOARD_SIZE * CELL_SIZE, BOARD_SIZE * CELL_SIZE);

    for (let y = 0; y < BOARD_SIZE; y += 1) {
      for (let x = 0; x < BOARD_SIZE; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#f8fafc";
        ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    if (state.food) {
      const foodX = state.food.x * CELL_SIZE + CELL_SIZE / 2;
      const foodY = state.food.y * CELL_SIZE + CELL_SIZE / 2;
      ctx.fillStyle = "#fb923c";
      ctx.beginPath();
      ctx.arc(foodX, foodY, CELL_SIZE * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    state.snake.forEach((segment, index) => {
      const inset = index === 0 ? 2 : 3;
      ctx.fillStyle = index === 0 ? "#166534" : "#22c55e";
      ctx.fillRect(
        segment.x * CELL_SIZE + inset,
        segment.y * CELL_SIZE + inset,
        CELL_SIZE - inset * 2,
        CELL_SIZE - inset * 2
      );
    });
  }

  function bindUi() {
    const canvas = document.getElementById("gameCanvas");
    const ctx = canvas.getContext("2d");
    const scoreValue = document.getElementById("scoreValue");
    const bestValue = document.getElementById("bestValue");
    const statusText = document.getElementById("statusText");
    const speedText = document.getElementById("speedText");
    const hintText = document.getElementById("hintText");
    const overlay = document.getElementById("overlay");
    const overlayTitle = document.getElementById("overlayTitle");
    const overlayText = document.getElementById("overlayText");
    const startBtn = document.getElementById("startBtn");
    const pauseBtn = document.getElementById("pauseBtn");
    const restartBtn = document.getElementById("restartBtn");
    const touchButtons = {
      ArrowUp: document.getElementById("touchUp"),
      ArrowLeft: document.getElementById("touchLeft"),
      ArrowRight: document.getElementById("touchRight"),
      ArrowDown: document.getElementById("touchDown")
    };
    const touchPause = document.getElementById("touchPause");

    const game = createGame(getStoredBestScore());
    let loopId = null;

    function updateOverlay(state) {
      if (state.phase === "running") {
        overlay.classList.remove("visible");
        return;
      }

      overlay.classList.add("visible");

      if (state.phase === "idle") {
        overlayTitle.textContent = "准备开始";
        overlayText.textContent = "点击开始游戏，或按方向键直接开局。";
      } else if (state.phase === "paused") {
        overlayTitle.textContent = "游戏暂停";
        overlayText.textContent = "按空格或暂停按钮继续。";
      } else if (state.phase === "won") {
        overlayTitle.textContent = "通关";
        overlayText.textContent = "整张棋盘都被你吃满了，重新开始再试一次。";
      } else {
        overlayTitle.textContent = "游戏结束";
        overlayText.textContent = state.message;
      }
    }

    function getStatusLabel(state) {
      if (state.phase === "running") {
        return "状态：进行中";
      }
      if (state.phase === "paused") {
        return "状态：已暂停";
      }
      if (state.phase === "gameover") {
        return "状态：已结束";
      }
      if (state.phase === "won") {
        return "状态：已通关";
      }
      return "状态：未开始";
    }

    function updateButtons(state) {
      startBtn.textContent = state.phase === "paused" ? "继续游戏" : "开始游戏";
      pauseBtn.textContent = state.phase === "paused" ? "继续" : "暂停";
      pauseBtn.disabled = state.phase === "idle" || state.phase === "gameover" || state.phase === "won";
    }

    function render() {
      const state = game.getState();
      drawBoard(ctx, state);
      scoreValue.textContent = String(state.score);
      bestValue.textContent = String(state.bestScore);
      statusText.textContent = getStatusLabel(state);
      speedText.textContent = `速度：${Math.round(1000 / state.tickMs)} 格/秒`;
      hintText.textContent = state.message;
      updateOverlay(state);
      updateButtons(state);
      storeBestScore(state.bestScore);
    }

    function scheduleLoop() {
      window.clearTimeout(loopId);
      const state = game.getState();
      if (state.phase !== "running") {
        return;
      }

      loopId = window.setTimeout(() => {
        game.tick();
        render();
        scheduleLoop();
      }, state.tickMs);
    }

    function syncAndLoop() {
      render();
      scheduleLoop();
    }

    function normalizeKey(key) {
      if (key === "w" || key === "W") return "ArrowUp";
      if (key === "s" || key === "S") return "ArrowDown";
      if (key === "a" || key === "A") return "ArrowLeft";
      if (key === "d" || key === "D") return "ArrowRight";
      return key;
    }

    startBtn.addEventListener("click", () => {
      game.start();
      syncAndLoop();
    });

    pauseBtn.addEventListener("click", () => {
      game.pause();
      syncAndLoop();
    });

    restartBtn.addEventListener("click", () => {
      game.restart();
      syncAndLoop();
    });

    Object.entries(touchButtons).forEach(([directionKey, button]) => {
      button.addEventListener("click", () => {
        game.queueDirection(directionKey);
        syncAndLoop();
      });
    });

    touchPause.addEventListener("click", () => {
      game.pause();
      syncAndLoop();
    });

    window.addEventListener("keydown", (event) => {
      const key = normalizeKey(event.key);

      if (key === " ") {
        event.preventDefault();
        game.pause();
        syncAndLoop();
        return;
      }

      if (!Object.prototype.hasOwnProperty.call(DIRECTIONS, key)) {
        return;
      }

      event.preventDefault();
      game.queueDirection(key);
      syncAndLoop();
    });

    render();
  }

  window.SnakeGame = {
    BOARD_SIZE,
    BASE_TICK_MS,
    SPEED_STEP_MS,
    MIN_TICK_MS,
    DIRECTIONS,
    createGame,
    createInitialState,
    getRandomFoodPosition,
    computeNextState
  };

  bindUi();
})();
