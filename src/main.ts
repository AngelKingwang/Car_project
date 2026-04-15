import './style.css';
import * as THREE from 'three';

// ============================================
// 游戏状态常量
// ============================================
const GameState = {
  START: 'START',
  PLAYING: 'PLAYING',
  GAMEOVER: 'GAMEOVER'
} as const;

type GameStateType = typeof GameState[keyof typeof GameState];

// ============================================
// 游戏配置常量
// ============================================
const CONFIG = {
  // 场景配置
  CAMERA_FOV: 75,
  CAMERA_NEAR: 0.1,
  CAMERA_FAR: 1000,
  CAMERA_OFFSET: new THREE.Vector3(0, 6, 8),
  
  // 玩家配置
  PLAYER_SIZE: 1,
  PLAYER_COLOR: 0x00ffff,
  PLAYER_SPEED: 0.3,
  PLAYER_JUMP_FORCE: 0.35,
  PLAYER_MAX_SPEED: 0.5,
  
  // 物理配置
  GRAVITY: 0.015,
  GROUND_Y: 0.5,
  
  // 障碍物配置
  OBSTACLE_SPAWN_RATE: 40, // 每多少帧生成一个
  OBSTACLE_SPAWN_Z: -80, // 障碍物生成位置（远处）
  OBSTACLE_MIN_X: -6,
  OBSTACLE_MAX_X: 6,
  OBSTACLE_REMOVE_Z: 15, // 玩家身后多少距离移除障碍物
  OBSTACLE_MOVE_SPEED: 0.4, // 障碍物向玩家移动的速度
  
  // 计分配置
  SCORE_INTERVAL: 100, // 每100分触发特效
};

// ============================================
// 游戏主类
// ============================================
class ParkourGame {
  // Three.js 核心对象
  private renderer!: THREE.WebGLRenderer;
  private camera!: THREE.PerspectiveCamera;
  private scene!: THREE.Scene;
  
  // 游戏对象
  private player!: THREE.Mesh;
  private playerBoundingBox!: THREE.Box3;
  private ground!: THREE.GridHelper;
  private obstacles: THREE.Mesh[] = [];
  private obstacleBoundingBoxes: THREE.Box3[] = [];
  private particles: THREE.Points[] = [];
  
  // 灯光
  private ambientLight!: THREE.AmbientLight;
  private directionalLight!: THREE.DirectionalLight;
  
  // 游戏状态
  private gameState: GameStateType = GameState.START;
  private score: number = 0;
  private frameCount: number = 0;

  private lastScoreMilestone: number = 0;
  
  // 玩家物理状态
  private playerVelocity: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private isGrounded: boolean = true;
  
  // 输入状态
  private keys: { [key: string]: boolean } = {};
  
  // UI 元素
  private scoreElement!: HTMLElement;
  private finalScoreElement!: HTMLElement;
  private gameOverlay!: HTMLElement;
  private startScreen!: HTMLElement;
  private gameoverScreen!: HTMLElement;
  private startBtn!: HTMLButtonElement;
  private restartBtn!: HTMLButtonElement;

  constructor() {
    this.init();
  }

  // ============================================
  // 初始化方法
  // ============================================
  private init(): void {
    this.initUI();
    this.initScene();
    this.initLights();
    this.initPlayer();
    this.initEventListeners();
    this.animate();
  }

  // 初始化 UI 引用
  private initUI(): void {
    this.scoreElement = document.getElementById('score')!;
    this.finalScoreElement = document.getElementById('final-score')!;
    this.gameOverlay = document.getElementById('game-overlay')!;
    this.startScreen = document.getElementById('start-screen')!;
    this.gameoverScreen = document.getElementById('gameover-screen')!;
    this.startBtn = document.getElementById('start-btn') as HTMLButtonElement;
    this.restartBtn = document.getElementById('restart-btn') as HTMLButtonElement;

    // 绑定按钮事件
    this.startBtn.addEventListener('click', () => this.startGame());
    this.restartBtn.addEventListener('click', () => this.restartGame());
  }

  // 初始化 Three.js 场景
  private initScene(): void {
    const container = document.getElementById('canvas-container')!;
    
    // 创建渲染器
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    // 开启阴影贴图
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    container.appendChild(this.renderer.domElement);

    // 创建场景
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);
    this.scene.fog = new THREE.Fog(0x1a1a2e, 20, 100);

    // 创建相机
    this.camera = new THREE.PerspectiveCamera(
      CONFIG.CAMERA_FOV,
      window.innerWidth / window.innerHeight,
      CONFIG.CAMERA_NEAR,
      CONFIG.CAMERA_FAR
    );
    this.camera.position.copy(CONFIG.CAMERA_OFFSET);
    this.camera.lookAt(0, 0, 0);

    // 创建网格地面
    this.ground = new THREE.GridHelper(200, 100, 0x444444, 0x222222);
    this.ground.position.y = 0;
    this.scene.add(this.ground);

    // 创建接收阴影的地面平面
    const planeGeometry = new THREE.PlaneGeometry(200, 200);
    const planeMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a2e,
      roughness: 0.8,
      metalness: 0.2
    });
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.01;
    plane.receiveShadow = true;
    this.scene.add(plane);
  }

  // 初始化灯光
  private initLights(): void {
    // 环境光
    this.ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    this.scene.add(this.ambientLight);

    // 平行光（主光源，产生阴影）
    this.directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    this.directionalLight.position.set(10, 20, 10);
    this.directionalLight.castShadow = true;
    
    // 配置阴影参数
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.directionalLight.shadow.camera.near = 0.5;
    this.directionalLight.shadow.camera.far = 100;
    this.directionalLight.shadow.camera.left = -50;
    this.directionalLight.shadow.camera.right = 50;
    this.directionalLight.shadow.camera.top = 50;
    this.directionalLight.shadow.camera.bottom = -50;
    
    this.scene.add(this.directionalLight);
  }

  // 初始化玩家角色
  private initPlayer(): void {
    const geometry = new THREE.BoxGeometry(CONFIG.PLAYER_SIZE, CONFIG.PLAYER_SIZE, CONFIG.PLAYER_SIZE);
    const material = new THREE.MeshStandardMaterial({
      color: CONFIG.PLAYER_COLOR,
      emissive: 0x004444,
      emissiveIntensity: 0.5,
      roughness: 0.3,
      metalness: 0.7
    });
    
    this.player = new THREE.Mesh(geometry, material);
    this.player.position.set(0, CONFIG.GROUND_Y + CONFIG.PLAYER_SIZE / 2, 0);
    this.player.castShadow = true;
    this.player.receiveShadow = true;
    
    this.scene.add(this.player);
    
    // 初始化玩家包围盒
    this.playerBoundingBox = new THREE.Box3();
    this.updatePlayerBoundingBox();
  }

  // 初始化事件监听
  private initEventListeners(): void {
    // 键盘事件
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      
      // 空格键跳跃
      if (e.code === 'Space' && this.isGrounded && this.gameState === GameState.PLAYING) {
        this.jump();
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // 窗口大小调整
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // ============================================
  // 游戏逻辑方法
  // ============================================
  
  // 开始游戏
  private startGame(): void {
    this.gameState = GameState.PLAYING;
    this.gameOverlay.classList.add('playing');
    this.startScreen.classList.add('hidden');
    this.score = 0;
    this.lastScoreMilestone = 0;
    this.updateScoreDisplay();
  }

  // 重新开始游戏
  private restartGame(): void {
    // 重置玩家位置和速度
    this.player.position.set(0, CONFIG.GROUND_Y + CONFIG.PLAYER_SIZE / 2, 0);
    this.playerVelocity.set(0, 0, 0);
    this.isGrounded = true;
    
    // 清除所有障碍物
    this.clearAllObstacles();
    
    // 清除所有粒子
    this.clearAllParticles();
    
    // 重置分数
    this.score = 0;
    this.lastScoreMilestone = 0;
    this.updateScoreDisplay();
    
    // 隐藏游戏结束界面
    this.gameoverScreen.classList.add('hidden');
    
    // 开始游戏
    this.startGame();
  }

  // 游戏结束
  private gameOver(): void {
    this.gameState = GameState.GAMEOVER;
    this.gameOverlay.classList.remove('playing');
    this.gameoverScreen.classList.remove('hidden');
    this.finalScoreElement.textContent = Math.floor(this.score).toString();
    console.log('Game Over');
  }

  // 跳跃
  private jump(): void {
    this.playerVelocity.y = CONFIG.PLAYER_JUMP_FORCE;
    this.isGrounded = false;
  }

  // 更新玩家包围盒
  private updatePlayerBoundingBox(): void {
    this.playerBoundingBox.setFromObject(this.player);
  }

  // 生成障碍物
  private spawnObstacle(): void {
    const types = ['cylinder', 'wall'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    let geometry: THREE.BufferGeometry;
    let material: THREE.MeshStandardMaterial;
    
    if (type === 'cylinder') {
      geometry = new THREE.CylinderGeometry(0.5, 0.5, 2, 16);
      material = new THREE.MeshStandardMaterial({
        color: 0xff3333,
        roughness: 0.4,
        metalness: 0.6
      });
    } else {
      geometry = new THREE.BoxGeometry(2, 2, 0.5);
      material = new THREE.MeshStandardMaterial({
        color: 0xff3333,
        roughness: 0.4,
        metalness: 0.6
      });
    }
    
    const obstacle = new THREE.Mesh(geometry, material);
    
    // 随机位置（在玩家前方远处生成，向玩家移动）
    const x = (Math.random() - 0.5) * (CONFIG.OBSTACLE_MAX_X - CONFIG.OBSTACLE_MIN_X);
    const z = CONFIG.OBSTACLE_SPAWN_Z;
    
    obstacle.position.set(x, CONFIG.GROUND_Y + 1, z);
    obstacle.castShadow = true;
    obstacle.receiveShadow = true;
    
    this.scene.add(obstacle);
    this.obstacles.push(obstacle);
    
    // 创建包围盒
    const boundingBox = new THREE.Box3();
    boundingBox.setFromObject(obstacle);
    this.obstacleBoundingBoxes.push(boundingBox);
  }

  // 清除所有障碍物
  private clearAllObstacles(): void {
    this.obstacles.forEach(obstacle => {
      this.scene.remove(obstacle);
      obstacle.geometry.dispose();
      (obstacle.material as THREE.Material).dispose();
    });
    this.obstacles = [];
    this.obstacleBoundingBoxes = [];
  }

  // 清除所有粒子
  private clearAllParticles(): void {
    this.particles.forEach(particle => {
      this.scene.remove(particle);
      particle.geometry.dispose();
      (particle.material as THREE.Material).dispose();
    });
    this.particles = [];
  }

  // 创建粒子特效
  private createParticleEffect(position: THREE.Vector3): void {
    const particleCount = 50;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities: THREE.Vector3[] = [];
    
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      
      // 随机速度
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 0.3,
        Math.random() * 0.3,
        (Math.random() - 0.5) * 0.3
      );
      velocities.push(velocity);
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const material = new THREE.PointsMaterial({
      color: 0xffaa00,
      size: 0.2,
      transparent: true,
      opacity: 1
    });
    
    const particleSystem = new THREE.Points(geometry, material);
    this.scene.add(particleSystem);
    
    // 存储粒子和其速度
    (particleSystem as any).velocities = velocities;
    (particleSystem as any).createdAt = Date.now();
    
    this.particles.push(particleSystem);
  }

  // 更新粒子
  private updateParticles(): void {
    const now = Date.now();
    
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i];
      const createdAt = (particle as any).createdAt;
      const velocities = (particle as any).velocities as THREE.Vector3[];
      
      // 1秒后移除
      if (now - createdAt > 1000) {
        this.scene.remove(particle);
        particle.geometry.dispose();
        (particle.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      
      // 更新位置
      const positions = particle.geometry.attributes.position.array as Float32Array;
      for (let j = 0; j < velocities.length; j++) {
        positions[j * 3] += velocities[j].x;
        positions[j * 3 + 1] += velocities[j].y;
        positions[j * 3 + 2] += velocities[j].z;
        
        // 重力影响
        velocities[j].y -= 0.01;
      }
      particle.geometry.attributes.position.needsUpdate = true;
      
      // 渐隐
      const age = (now - createdAt) / 1000;
      (particle.material as THREE.PointsMaterial).opacity = 1 - age;
    }
  }

  // 更新分数显示
  private updateScoreDisplay(): void {
    this.scoreElement.textContent = Math.floor(this.score).toString();
  }

  // 检查分数里程碑
  private checkScoreMilestone(): void {
    const currentMilestone = Math.floor(this.score / CONFIG.SCORE_INTERVAL) * CONFIG.SCORE_INTERVAL;
    if (currentMilestone > this.lastScoreMilestone) {
      this.lastScoreMilestone = currentMilestone;
      this.createParticleEffect(this.player.position.clone());
    }
  }

  // ============================================
  // 游戏主循环
  // ============================================
  private animate(): void {
    requestAnimationFrame(() => this.animate());
    
    // 更新粒子（始终更新，即使在非游戏状态）
    this.updateParticles();
    
    if (this.gameState !== GameState.PLAYING) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    
    this.frameCount++;
    
    // ===== 玩家移动控制 =====
    // 直接设置速度而不是累加，响应更直接
    let targetVelX = 0;
    let targetVelZ = 0;
    
    if (this.keys['KeyW'] || this.keys['ArrowUp']) {
      targetVelZ = -CONFIG.PLAYER_SPEED; // W: 向屏幕里（Z-方向）移动
    }
    if (this.keys['KeyS'] || this.keys['ArrowDown']) {
      targetVelZ = CONFIG.PLAYER_SPEED; // S: 向屏幕外（Z+方向）移动
    }
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      targetVelX = -CONFIG.PLAYER_SPEED; // A: 向左（X-方向）移动
    }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      targetVelX = CONFIG.PLAYER_SPEED; // D: 向右（X+方向）移动
    }
    
    // 平滑过渡到目标速度
    this.playerVelocity.x += (targetVelX - this.playerVelocity.x) * 0.2;
    this.playerVelocity.z += (targetVelZ - this.playerVelocity.z) * 0.2;
    
    // ===== 物理更新 =====
    // 重力
    this.playerVelocity.y -= CONFIG.GRAVITY;
    
    // 应用速度
    this.player.position.add(this.playerVelocity);
    
    // 地面碰撞检测
    const groundLevel = CONFIG.GROUND_Y + CONFIG.PLAYER_SIZE / 2;
    if (this.player.position.y <= groundLevel) {
      this.player.position.y = groundLevel;
      this.playerVelocity.y = 0;
      this.isGrounded = true;
    }
    
    // 边界限制（限制玩家在屏幕可见区域内移动）
    this.player.position.x = Math.max(-8, Math.min(8, this.player.position.x));
    this.player.position.z = Math.max(-5, Math.min(5, this.player.position.z));
    
    // 更新玩家包围盒
    this.updatePlayerBoundingBox();
    
    // ===== 相机跟随（固定视角，不随玩家Z轴移动） =====
    const targetPosition = new THREE.Vector3(
      this.player.position.x * 0.5, // 相机轻微跟随玩家X移动
      CONFIG.CAMERA_OFFSET.y,
      CONFIG.CAMERA_OFFSET.z
    );
    this.camera.position.lerp(targetPosition, 0.1);
    this.camera.lookAt(this.player.position.x * 0.3, 0, 0);
    
    // ===== 障碍物生成 =====
    if (this.frameCount % CONFIG.OBSTACLE_SPAWN_RATE === 0) {
      this.spawnObstacle();
    }
    
    // ===== 障碍物更新和碰撞检测 =====
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obstacle = this.obstacles[i];
      const boundingBox = this.obstacleBoundingBoxes[i];
      
      // 障碍物向玩家移动（Z+方向）
      obstacle.position.z += CONFIG.OBSTACLE_MOVE_SPEED;
      
      // 更新包围盒
      boundingBox.setFromObject(obstacle);
      
      // 碰撞检测
      if (this.playerBoundingBox.intersectsBox(boundingBox)) {
        this.gameOver();
        return;
      }
      
      // 移除穿过玩家的障碍物
      if (obstacle.position.z > CONFIG.OBSTACLE_REMOVE_Z) {
        this.scene.remove(obstacle);
        obstacle.geometry.dispose();
        (obstacle.material as THREE.Material).dispose();
        this.obstacles.splice(i, 1);
        this.obstacleBoundingBoxes.splice(i, 1);
      }
    }
    
    // ===== 分数更新 =====
    this.score += 0.1;
    this.updateScoreDisplay();
    this.checkScoreMilestone();
    
    // ===== 渲染 =====
    this.renderer.render(this.scene, this.camera);
  }
}

// ============================================
// 启动游戏
// ============================================
new ParkourGame();
