import * as THREE from 'three'
import './style.css'

type GameState = 'START' | 'PLAYING' | 'GAMEOVER'

class ParkourGame {
  private scene!: THREE.Scene
  private camera!: THREE.PerspectiveCamera
  private renderer!: THREE.WebGLRenderer
  private player!: THREE.Mesh
  private obstacles: THREE.Mesh[] = []
  private particles: THREE.Points[] = []
  private keys: { [key: string]: boolean } = {}
  private velocity: THREE.Vector3 = new THREE.Vector3()
  private isOnGround: boolean = true
  private gameState: GameState = 'PLAYING'
  private score: number = 0
  private lastObstacleZ: number = 0
  private animationId: number | null = null
  private scoreElement!: HTMLElement
  private gameOverElement!: HTMLElement
  private finalScoreElement!: HTMLElement
  private restartButton!: HTMLElement

  private readonly GRAVITY: number = -0.015
  private readonly JUMP_FORCE: number = 0.35
  private readonly MOVE_SPEED: number = 0.2
  private readonly GROUND_LEVEL: number = 0

  constructor() {
    this.initUI()
    this.initScene()
    this.initLights()
    this.initGround()
    this.initPlayer()
    this.initControls()
    this.startGameLoop()
  }

  private initUI(): void {
    const app = document.getElementById('app')!
    
    const scoreboard = document.createElement('div')
    scoreboard.id = 'scoreboard'
    scoreboard.textContent = '分数: 0'
    app.appendChild(scoreboard)
    this.scoreElement = scoreboard

    const gameOver = document.createElement('div')
    gameOver.id = 'game-over'
    gameOver.innerHTML = `
      <h1>游戏结束</h1>
      <div id="final-score">最终得分: 0</div>
      <button id="restart-btn">重新开始</button>
    `
    app.appendChild(gameOver)
    this.gameOverElement = gameOver
    this.finalScoreElement = document.getElementById('final-score')!
    this.restartButton = document.getElementById('restart-btn')!

    const controlsHint = document.createElement('div')
    controlsHint.id = 'controls-hint'
    controlsHint.textContent = 'WASD 移动 | 空格 跳跃'
    app.appendChild(controlsHint)

    this.restartButton.addEventListener('click', () => this.restartGame())
  }

  private initScene(): void {
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x87ceeb)

    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    )
    this.camera.position.set(0, 8, 12)

    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    document.getElementById('app')!.appendChild(this.renderer.domElement)

    window.addEventListener('resize', () => this.onWindowResize())
  }

  private initLights(): void {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
    this.scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
    directionalLight.position.set(50, 100, 50)
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.width = 2048
    directionalLight.shadow.mapSize.height = 2048
    directionalLight.shadow.camera.near = 0.5
    directionalLight.shadow.camera.far = 500
    directionalLight.shadow.camera.left = -100
    directionalLight.shadow.camera.right = 100
    directionalLight.shadow.camera.top = 100
    directionalLight.shadow.camera.bottom = -100
    this.scene.add(directionalLight)
  }

  private initGround(): void {
    const gridHelper = new THREE.GridHelper(500, 100, 0x444444, 0x444444)
    gridHelper.position.y = -0.01
    this.scene.add(gridHelper)

    const groundGeometry = new THREE.PlaneGeometry(500, 500)
    const groundMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x228b22,
      roughness: 0.8
    })
    const ground = new THREE.Mesh(groundGeometry, groundMaterial)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.scene.add(ground)
  }

  private initPlayer(): void {
    const playerGeometry = new THREE.BoxGeometry(1, 1, 1)
    const playerMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ff88,
      emissive: 0x00ff88,
      emissiveIntensity: 0.3,
      metalness: 0.3,
      roughness: 0.5
    })
    this.player = new THREE.Mesh(playerGeometry, playerMaterial)
    this.player.position.set(0, 1, 0)
    this.player.castShadow = true
    this.scene.add(this.player)
  }

  private initControls(): void {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true
    })

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false
    })
  }

  private onWindowResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  private spawnObstacle(): void {
    const types = ['cylinder', 'box']
    const type = types[Math.floor(Math.random() * types.length)]
    
    let geometry: THREE.BufferGeometry
    if (type === 'cylinder') {
      geometry = new THREE.CylinderGeometry(0.5, 0.5, 3, 8)
    } else {
      geometry = new THREE.BoxGeometry(2, 2, 2)
    }

    const material = new THREE.MeshStandardMaterial({
      color: 0xff4444,
      emissive: 0xff0000,
      emissiveIntensity: 0.2
    })

    const obstacle = new THREE.Mesh(geometry, material)
    const offsetX = (Math.random() - 0.5) * 10
    obstacle.position.set(
      Math.max(-4, Math.min(4, offsetX)),
      type === 'cylinder' ? 1.5 : 1,
      this.player.position.z - 80 - Math.random() * 30
    )
    obstacle.castShadow = true
    obstacle.receiveShadow = true
    
    this.scene.add(obstacle)
    this.obstacles.push(obstacle)
  }

  private checkCollisions(): boolean {
    const playerBox = new THREE.Box3().setFromObject(this.player)

    for (const obstacle of this.obstacles) {
      const obstacleBox = new THREE.Box3().setFromObject(obstacle)
      if (playerBox.intersectsBox(obstacleBox)) {
        return true
      }
    }
    return false
  }

  private createParticles(position: THREE.Vector3): void {
    const particleCount = 50
    const positions = new Float32Array(particleCount * 3)
    const velocities: THREE.Vector3[] = []

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = position.y
      positions[i * 3 + 2] = position.z
      
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 0.3,
        Math.random() * 0.3,
        (Math.random() - 0.5) * 0.3
      ))
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: 0xffff00,
      size: 0.3,
      transparent: true,
      opacity: 1
    })

    const particleSystem = new THREE.Points(geometry, material)
    this.scene.add(particleSystem)
    this.particles.push(particleSystem)

    let frame = 0
    const maxFrames = 60

    const animateParticles = () => {
      if (frame >= maxFrames || this.gameState !== 'PLAYING') {
        this.scene.remove(particleSystem)
        geometry.dispose()
        material.dispose()
        const index = this.particles.indexOf(particleSystem)
        if (index > -1) this.particles.splice(index, 1)
        return
      }

      const posAttribute = particleSystem.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < particleCount; i++) {
        posAttribute.setX(i, posAttribute.getX(i) + velocities[i].x)
        posAttribute.setY(i, posAttribute.getY(i) + velocities[i].y - 0.01)
        posAttribute.setZ(i, posAttribute.getZ(i) + velocities[i].z)
      }
      posAttribute.needsUpdate = true
      
      material.opacity = 1 - frame / maxFrames

      frame++
      requestAnimationFrame(animateParticles)
    }

    animateParticles()
  }

  private handleInput(): void {
    if (this.keys['KeyW'] || this.keys['ArrowUp']) {
      this.velocity.z = -this.MOVE_SPEED
    } else if (this.keys['KeyS'] || this.keys['ArrowDown']) {
      this.velocity.z = this.MOVE_SPEED * 0.5
    } else {
      this.velocity.z = -this.MOVE_SPEED * 0.5
    }

    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      this.velocity.x = -this.MOVE_SPEED
    } else if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      this.velocity.x = this.MOVE_SPEED
    } else {
      this.velocity.x *= 0.85
    }

    if ((this.keys['Space']) && this.isOnGround) {
      this.velocity.y = this.JUMP_FORCE
      this.isOnGround = false
    }
  }

  private updatePhysics(): void {
    if (!this.isOnGround) {
      this.velocity.y += this.GRAVITY
    }

    this.player.position.add(this.velocity)

    if (this.player.position.y <= this.GROUND_LEVEL + 0.5) {
      this.player.position.y = this.GROUND_LEVEL + 0.5
      this.velocity.y = 0
      this.isOnGround = true
    }

    this.player.position.x = Math.max(-4, Math.min(4, this.player.position.x))
  }

  private updateCamera(): void {
    const targetX = this.player.position.x
    const targetY = this.player.position.y + 6
    const targetZ = this.player.position.z + 14

    this.camera.position.x += (targetX - this.camera.position.x) * 0.05
    this.camera.position.y += (targetY - this.camera.position.y) * 0.05
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.05

    this.camera.lookAt(
      this.player.position.x,
      this.player.position.y + 1,
      this.player.position.z - 5
    )
  }

  private manageObstacles(): void {
    if (this.player.position.z - this.lastObstacleZ < -50) {
      this.spawnObstacle()
      this.lastObstacleZ = this.player.position.z
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      if (this.obstacles[i].position.z > this.player.position.z + 20) {
        this.scene.remove(this.obstacles[i])
        this.obstacles[i].geometry.dispose()
        ;(this.obstacles[i].material as THREE.Material).dispose()
        this.obstacles.splice(i, 1)
      }
    }
  }

  private updateScore(): void {
    this.score++
    this.scoreElement.textContent = `分数: ${this.score}`

    if (this.score % 100 === 0) {
      this.createParticles(this.player.position.clone())
    }
  }

  private gameOver(): void {
    this.gameState = 'GAMEOVER'
    console.log('Game Over')
    this.finalScoreElement.textContent = `最终得分: ${this.score}`
    this.gameOverElement.classList.add('active')
  }

  private restartGame(): void {
    this.gameState = 'PLAYING'
    this.gameOverElement.classList.remove('active')
    
    this.player.position.set(0, 1, 0)
    this.velocity.set(0, 0, 0)
    this.isOnGround = true
    this.score = 0
    this.lastObstacleZ = 0
    this.scoreElement.textContent = '分数: 0'

    for (const obstacle of this.obstacles) {
      this.scene.remove(obstacle)
      obstacle.geometry.dispose()
      ;(obstacle.material as THREE.Material).dispose()
    }
    this.obstacles = []
  }

  private gameLoop(): void {
    if (this.gameState === 'PLAYING') {
      this.handleInput()
      this.updatePhysics()
      this.updateCamera()
      this.manageObstacles()
      this.updateScore()

      if (this.checkCollisions()) {
        this.gameOver()
      }
    }

    this.renderer.render(this.scene, this.camera)
    this.animationId = requestAnimationFrame(() => this.gameLoop())
  }

  private startGameLoop(): void {
    this.gameLoop()
  }

  public dispose(): void {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId)
    }
    window.removeEventListener('resize', () => this.onWindowResize())
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ParkourGame()
})
