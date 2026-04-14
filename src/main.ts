import * as THREE from 'three';

enum GameState {
  START = 'START',
  PLAYING = 'PLAYING',
  GAMEOVER = 'GAMEOVER'
}

interface Particle {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

class Game {
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private player: THREE.Mesh;
  private playerBoundingBox: THREE.Box3;
  private obstacles: THREE.Mesh[] = [];
  private particles: Particle[] = [];
  private keys: { [key: string]: boolean } = {};
  private playerVelocity: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private isGrounded: boolean = true;
  private gravity: number = -30;
  private jumpForce: number = 12;
  private moveSpeed: number = 8;
  private groundLevel: number = 0.5;
  private gameState: GameState = GameState.START;
  private score: number = 0;
  private lastObstacleZ: number = 0;
  private obstacleSpawnDistance: number = 15;
  private animationId: number = 0;
  private lastScoreMilestone: number = 0;
  private directionalLight: THREE.DirectionalLight;
  private ground: THREE.Mesh;

  private scoreBoard: HTMLElement;
  private startScreen: HTMLElement;
  private gameOverScreen: HTMLElement;
  private finalScore: HTMLElement;
  private startBtn: HTMLElement;
  private restartBtn: HTMLElement;

  constructor() {
    this.renderer = this.createRenderer();
    this.camera = this.createCamera();
    this.scene = this.createScene();
    this.directionalLight = this.createLights();
    this.ground = this.createGround();
    this.player = this.createPlayer();
    this.playerBoundingBox = new THREE.Box3();

    this.scoreBoard = document.getElementById('score-board')!;
    this.startScreen = document.getElementById('start-screen')!;
    this.gameOverScreen = document.getElementById('game-over-screen')!;
    this.finalScore = document.getElementById('final-score')!;
    this.startBtn = document.getElementById('start-btn')!;
    this.restartBtn = document.getElementById('restart-btn')!;

    this.setupEventListeners();
    this.setupResizeHandler();
    this.updatePlayerBoundingBox();
    this.animate();
  }

  private createRenderer(): THREE.WebGLRenderer {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('app')!.appendChild(renderer.domElement);
    return renderer;
  }

  private createCamera(): THREE.PerspectiveCamera {
    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 8, 12);
    camera.lookAt(0, 0, 0);
    return camera;
  }

  private createScene(): THREE.Scene {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    scene.fog = new THREE.Fog(0x1a1a2e, 20, 80);

    const gridHelper = new THREE.GridHelper(200, 200, 0x444444, 0x222222);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    return scene;
  }

  private createLights(): THREE.DirectionalLight {
    const ambientLight = new THREE.AmbientLight(0x404040, 0.5);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 100;
    directionalLight.shadow.camera.left = -30;
    directionalLight.shadow.camera.right = 30;
    directionalLight.shadow.camera.top = 30;
    directionalLight.shadow.camera.bottom = -30;
    this.scene.add(directionalLight);

    const hemisphereLight = new THREE.HemisphereLight(0x87ceeb, 0x362f2d, 0.3);
    this.scene.add(hemisphereLight);

    return directionalLight;
  }

  private createGround(): THREE.Mesh {
    const groundGeometry = new THREE.PlaneGeometry(200, 200);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x2d2d44,
      roughness: 0.8,
      metalness: 0.2
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    return ground;
  }

  private createPlayer(): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0x00ff88,
      emissive: 0x00ff88,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.7
    });
    const player = new THREE.Mesh(geometry, material);
    player.position.set(0, this.groundLevel, 0);
    player.castShadow = true;
    player.receiveShadow = true;
    this.scene.add(player);
    return player;
  }

  private setupEventListeners(): void {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    this.startBtn.addEventListener('click', () => {
      this.startGame();
    });

    this.restartBtn.addEventListener('click', () => {
      this.restartGame();
    });
  }

  private setupResizeHandler(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private startGame(): void {
    this.gameState = GameState.PLAYING;
    this.startScreen.classList.add('hidden');
    this.score = 0;
    this.updateScoreDisplay();
  }

  private restartGame(): void {
    this.gameState = GameState.PLAYING;
    this.gameOverScreen.style.display = 'none';
    
    this.player.position.set(0, this.groundLevel, 0);
    this.playerVelocity.set(0, 0, 0);
    this.isGrounded = true;
    this.score = 0;
    this.lastScoreMilestone = 0;
    this.lastObstacleZ = 0;
    
    this.obstacles.forEach(obstacle => {
      this.scene.remove(obstacle);
      obstacle.geometry.dispose();
      (obstacle.material as THREE.Material).dispose();
    });
    this.obstacles = [];
    
    this.particles.forEach(particle => {
      this.scene.remove(particle.points);
      particle.points.geometry.dispose();
      (particle.points.material as THREE.Material).dispose();
    });
    this.particles = [];
    
    this.updateScoreDisplay();
    this.animate();
  }

  private gameOver(): void {
    this.gameState = GameState.GAMEOVER;
    console.log('Game Over');
    this.finalScore.textContent = `得分: ${Math.floor(this.score)}`;
    this.gameOverScreen.style.display = 'flex';
    cancelAnimationFrame(this.animationId);
  }

  private updateScoreDisplay(): void {
    this.scoreBoard.textContent = `Score: ${Math.floor(this.score)}`;
  }

  private updatePlayerBoundingBox(): void {
    this.playerBoundingBox.setFromObject(this.player);
  }

  private createObstacle(): void {
    const obstacleTypes = ['cylinder', 'box', 'wall'];
    const type = obstacleTypes[Math.floor(Math.random() * obstacleTypes.length)];
    
    let geometry: THREE.BufferGeometry;
    let height: number;
    
    switch (type) {
      case 'cylinder':
        height = 1 + Math.random() * 2;
        geometry = new THREE.CylinderGeometry(0.5, 0.5, height, 16);
        break;
      case 'box':
        height = 1 + Math.random() * 2;
        geometry = new THREE.BoxGeometry(1, height, 1);
        break;
      case 'wall':
        height = 1.5 + Math.random();
        geometry = new THREE.BoxGeometry(3 + Math.random() * 2, height, 0.5);
        break;
      default:
        height = 1.5;
        geometry = new THREE.BoxGeometry(1, height, 1);
    }

    const material = new THREE.MeshStandardMaterial({
      color: 0xff4444,
      emissive: 0xff2222,
      emissiveIntensity: 0.2,
      roughness: 0.4,
      metalness: 0.6
    });

    const obstacle = new THREE.Mesh(geometry, material);
    
    const xPos = (Math.random() - 0.5) * 10;
    const zPos = this.player.position.z - this.obstacleSpawnDistance - Math.random() * 10;
    
    obstacle.position.set(xPos, height / 2, zPos);
    obstacle.castShadow = true;
    obstacle.receiveShadow = true;
    
    this.scene.add(obstacle);
    this.obstacles.push(obstacle);
  }

  private cleanupObstacles(): void {
    const removeDistance = 30;
    const obstaclesToRemove: number[] = [];
    
    this.obstacles.forEach((obstacle, index) => {
      if (obstacle.position.z > this.player.position.z + removeDistance) {
        this.scene.remove(obstacle);
        obstacle.geometry.dispose();
        (obstacle.material as THREE.Material).dispose();
        obstaclesToRemove.push(index);
      }
    });
    
    obstaclesToRemove.reverse().forEach(index => {
      this.obstacles.splice(index, 1);
    });
  }

  private checkCollisions(): boolean {
    this.updatePlayerBoundingBox();
    
    for (const obstacle of this.obstacles) {
      const obstacleBox = new THREE.Box3().setFromObject(obstacle);
      if (this.playerBoundingBox.intersectsBox(obstacleBox)) {
        return true;
      }
    }
    return false;
  }

  private createParticleEffect(position: THREE.Vector3): void {
    const particleCount = 50;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      
      velocities[i * 3] = (Math.random() - 0.5) * 10;
      velocities[i * 3 + 1] = Math.random() * 8 + 2;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 10;
      
      const colorChoice = Math.random();
      if (colorChoice < 0.33) {
        colors[i * 3] = 1;
        colors[i * 3 + 1] = 0.8;
        colors[i * 3 + 2] = 0;
      } else if (colorChoice < 0.66) {
        colors[i * 3] = 1;
        colors[i * 3 + 1] = 0.4;
        colors[i * 3 + 2] = 0;
      } else {
        colors[i * 3] = 0;
        colors[i * 3 + 1] = 1;
        colors[i * 3 + 2] = 0.5;
      }
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
      size: 0.15,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending
    });
    
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    
    this.particles.push({
      points,
      velocities,
      life: 0,
      maxLife: 1
    });
  }

  private updateParticles(delta: number): void {
    const particlesToRemove: number[] = [];
    
    this.particles.forEach((particle, index) => {
      particle.life += delta;
      
      if (particle.life >= particle.maxLife) {
        this.scene.remove(particle.points);
        particle.points.geometry.dispose();
        (particle.points.material as THREE.Material).dispose();
        particlesToRemove.push(index);
        return;
      }
      
      const positions = particle.points.geometry.attributes.position.array as Float32Array;
      
      for (let i = 0; i < positions.length / 3; i++) {
        positions[i * 3] += particle.velocities[i * 3] * delta;
        positions[i * 3 + 1] += particle.velocities[i * 3 + 1] * delta;
        positions[i * 3 + 2] += particle.velocities[i * 3 + 2] * delta;
        
        particle.velocities[i * 3 + 1] -= 15 * delta;
      }
      
      particle.points.geometry.attributes.position.needsUpdate = true;
      
      const progress = particle.life / particle.maxLife;
      (particle.points.material as THREE.PointsMaterial).opacity = 1 - progress;
    });
    
    particlesToRemove.reverse().forEach(index => {
      this.particles.splice(index, 1);
    });
  }

  private handleInput(delta: number): void {
    if (this.gameState !== GameState.PLAYING) return;

    const moveDirection = new THREE.Vector3(0, 0, 0);

    if (this.keys['KeyW']) {
      moveDirection.z -= 1;
    }
    if (this.keys['KeyS']) {
      moveDirection.z += 1;
    }
    if (this.keys['KeyA']) {
      moveDirection.x -= 1;
    }
    if (this.keys['KeyD']) {
      moveDirection.x += 1;
    }

    if (moveDirection.length() > 0) {
      moveDirection.normalize();
      this.player.position.x += moveDirection.x * this.moveSpeed * delta;
      this.player.position.z += moveDirection.z * this.moveSpeed * delta;
    }

    if (this.keys['Space'] && this.isGrounded) {
      this.playerVelocity.y = this.jumpForce;
      this.isGrounded = false;
    }
  }

  private updatePhysics(delta: number): void {
    if (this.gameState !== GameState.PLAYING) return;

    this.playerVelocity.y += this.gravity * delta;
    this.player.position.y += this.playerVelocity.y * delta;

    if (this.player.position.y <= this.groundLevel) {
      this.player.position.y = this.groundLevel;
      this.playerVelocity.y = 0;
      this.isGrounded = true;
    }

    this.player.position.x = Math.max(-8, Math.min(8, this.player.position.x));
  }

  private updateCamera(): void {
    const targetPosition = new THREE.Vector3(
      this.player.position.x,
      this.player.position.y + 6,
      this.player.position.z + 10
    );
    
    this.camera.position.lerp(targetPosition, 0.1);
    this.camera.lookAt(this.player.position);
  }

  private updateObstacles(): void {
    if (this.gameState !== GameState.PLAYING) return;

    if (this.player.position.z < this.lastObstacleZ - 8) {
      this.createObstacle();
      this.lastObstacleZ = this.player.position.z;
    }

    this.cleanupObstacles();
  }

  private updateScore(delta: number): void {
    if (this.gameState !== GameState.PLAYING) return;
    
    this.score += delta * 10;
    this.updateScoreDisplay();
    
    const currentMilestone = Math.floor(this.score / 100) * 100;
    if (currentMilestone > this.lastScoreMilestone && currentMilestone > 0) {
      this.lastScoreMilestone = currentMilestone;
      this.createParticleEffect(this.player.position.clone());
    }
  }

  private animate = (): void => {
    this.animationId = requestAnimationFrame(this.animate);

    const delta = 1 / 60;

    if (this.gameState === GameState.PLAYING) {
      this.handleInput(delta);
      this.updatePhysics(delta);
      this.updateObstacles();
      this.updateScore(delta);

      if (this.checkCollisions()) {
        this.gameOver();
      }
    }

    this.updateCamera();
    this.updateParticles(delta);

    this.directionalLight.position.x = this.player.position.x + 10;
    this.directionalLight.position.z = this.player.position.z + 10;
    this.directionalLight.target.position.copy(this.player.position);
    this.directionalLight.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);
  };
}

new Game();
