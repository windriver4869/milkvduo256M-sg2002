/**
 * MilkV-Duo PCB原理图绘制和交互逻辑 
*/
console.log("JointJS version:", joint.version);
class PCBSchematic {
    constructor() {
        this.graph = new joint.dia.Graph();
        this.paper = null;
        this.socket = null;
        this.components = {};
        this.connectionRetries = 0;
        this.maxRetries = 5;
        this.socketIOLoaded = false;        
        this.initPaper();
        this.drawRealisticMilkvDuo();
        this.bindEvents();
        
        // 检查SocketIO是否已加载，如果已加载则初始化连接
        if (typeof io !== 'undefined') {
            this.socketIOLoaded = true;
            this.initSocket();
        } else {
            console.log("等待SocketIO加载...");
            this.addLog("等待SocketIO库加载...");
        }
        
        this.addLog("PCB原理图初始化完成");
    }

    /**
     * 设置SocketIO已加载标志并初始化连接
     */
    setSocketIOLoaded() {
        if (!this.socketIOLoaded && typeof io !== 'undefined') {
            this.socketIOLoaded = true;
            this.addLog("SocketIO库加载完成，正在建立连接...");
            this.initSocket();
        }
    }

    /**
     * 初始化画布
     */
    initPaper() {
        try {
            const paperElement = document.getElementById('pcb-schematic');
            if (!paperElement) {
                throw new Error('找不到画布元素 #pcb-schematic');
            }

            this.paper = new joint.dia.Paper({
                el: paperElement,
                model: this.graph,
                width: 3000,
                height: 2000,
                gridSize: 10,
                drawGrid: true,
                background: {
                    color: '#f8f9fa'
                }
            });
            console.log("✅ 画布初始化成功");
        } catch (error) {
            console.error("❌ 画布初始化失败:", error);
            this.addLog("❌ 画布初始化失败: " + error.message);
        }
    }

    /**
     * 初始化Socket连接 - 简化版本
     */
    initSocket() {
        try {
            if (typeof io === 'undefined') {
                throw new Error('SocketIO库未加载');
            }

            console.log("正在连接到后端SocketIO服务...");
            this.addLog("正在连接到后端服务...");

            // 简单的连接
            this.socket = io();

            // 连接成功
            this.socket.on('connect', () => {
                console.log("✅ SocketIO连接成功");
                this.updateBackendStatus('connected');
                this.addLog("已连接到后端服务");
            });

            // 连接断开
            this.socket.on('disconnect', (reason) => {
                console.log("❌ SocketIO连接断开:", reason);
                this.updateBackendStatus('disconnected');
                this.addLog(`后端连接断开: ${reason}`);
            });

            // 连接错误
            this.socket.on('connect_error', (error) => {
                console.error("❌ SocketIO连接错误:", error);
                this.addLog(`连接错误: ${error.message}`);
            });

            // 处理硬件状态更新
            this.socket.on('hardware_state_update', (data) => {
                this.updateHardwareState(data);
            });

            // 处理模拟状态
            this.socket.on('simulation_status', (data) => {
                this.updateQEMUStatus(data.status);
                this.addLog(`模拟状态: ${data.status}`);
            });

            // 处理系统日志
            this.socket.on('system_log', (data) => {
                this.addLog(data.message);
            });

        } catch (error) {
            console.error("❌ Socket初始化失败:", error);
            this.addLog("❌ Socket初始化失败: " + error.message);
        }
    }

    /**
    * 绘制真实的MilkV-Duo 2D模型
    */ 
     
    drawRealisticMilkvDuo() {
    console.log("JointJS version:", joint.version);
        try {
            this.graph.clear();
            this.components = {};
            
            const centerX = 400, centerY = 300;
            
            // 1. 绘制PCB板主体
            this.drawPCBBoard(centerX, centerY);
            
            // 2. 绘制主芯片SG2002
            this.drawMainChip(centerX, centerY);
            
            // 3. 绘制引脚排针
            this.drawLeftPins(centerX-150, centerY-250);
            this.drawRightPins(centerX-150, centerY-250);
            // 4. 绘制USB Type-C接口
             this.drawRealUSBC(centerX + 180, centerY - 50);
            
            // 5. 绘制摄像头接口
            this.components.camSocket = this.createCamSocket(centerX - 220, centerY - 80);
            
            // 6. 绘制LED指示灯
            this.drawRealLED(centerX -100 , centerY -220 , 'GP25');
            
            // 7. 绘制TF Socket (MicroSD卡槽)
            this.drawTFSocket(centerX - 180, centerY + 40);
            
            // 8. 绘制其他元件
            
           
            
            this.addLog("✅ 真实2D仿真模型绘制完成");
            
        } catch (error) {
            console.error("2D模型绘制错误:", error);
            this.addLog("❌ 2D模型绘制失败: " + error.message);
        }
    }
    
      
      drawPCBBoard(centerX, centerY){  
        try {
            this.graph.clear();
            this.components = {};
              
            // 创建处理器主体
            const processor = new joint.shapes.standard.Rectangle({
                position: { x: centerX - 150, y: centerY - 250 },
                size: { width: 300, height: 500 },
                attrs: {
                    body: {
                        fill: '#0a5c36',
                        stroke: '#000000',
                        strokeWidth: 3,
                        rx: 5,
                        ry: 5,
                        filter: 'url(#pcbTexture)'
                    },                   
                }
            });
            this.graph.addCell(processor);
            this.components.processor = processor;
            
            // 创建LED - 连接到GPIO13
            this.components.led1 = this.createLED('led13', 125, 430, 'GP13',0);
            
            // 创建按钮 - 连接到GPIO12
            this.components.button1 = this.createButton('button1', 120, 405, 'GP12');


            this.addLog("✅ PCB原理图绘制完成 - 完整引脚版本");
            //this.addPCBTextureFilter()
        } catch (error) {
            console.error("原理图绘制错误:", error);
            this.addLog("❌ 原理图绘制失败: " + error.message);
        }
    }

drawMainChip(centerX, centerY) {
        const chipBody = new joint.shapes.standard.Rectangle({
            position: { x: centerX - 50, y: centerY - 50 },
            size: { width: 100, height: 100 },
            attrs: {
                body: {                           
                    fill: '#1a1a1a',
                    stroke: '#000000',
                    strokeWidth: 2,
                }   
                }     
        });
        this.graph.addCell(chipBody);
        
        const testText = new joint.shapes.basic.Text({
        position: { x: centerX - 40, y: centerY - 10 },
        size: { width: 80, height: 20 },
        attrs: {
            text: {
                text: 'SG2002',
                'fill': '#ffffff',
                'font-size': 12
            }
        }
    });
    this.graph.addCell(testText);
        const pinLength = 2;
        const pinSpacing = 6;
        
        // 顶部引脚
        for (let i = 0; i < 12; i++) {
            const x = centerX - 50 + 17 + i * pinSpacing;
            const pin = new joint.shapes.standard.Rectangle({
                position: { x: x, y: centerY - 50 -1 - pinLength },
                size: { width: 2, height: pinLength },
                attrs: {
                    body: {
                        stroke: '#D4D4D4',
                        strokeWidth: 2,
                        fill: '#c0c0c0'
                    }
                }
            });
            this.graph.addCell(pin);
        }
        
        // 底部引脚
        for (let i = 0; i < 12; i++) {
            const x = centerX - 50 + 17 + i * pinSpacing;
            const pin = new joint.shapes.standard.Rectangle({
                position: { x: x, y: centerY + 50 + 1 },
                size: { width: 2, height: pinLength },
                attrs: {
                    body: {                        
                        stroke: '#D4D4D4',
                        strokeWidth: 2,
                        fill: '#c0c0c0'
                    }
                }
            });
            this.graph.addCell(pin);
        }
        
        // 左侧引脚
        for (let i = 0; i < 12; i++) {
            const y = centerY - 50 + 17 + i * pinSpacing;
            const pin = new joint.shapes.standard.Rectangle({
                position: { x: centerX - 50 -1- pinLength, y: y },
                size: { width: pinLength, height: 2 },
                attrs: {
                    body: {
                        stroke: '#D4D4D4',
                        strokeWidth: 2,
                        fill: '#c0c0c0'
                    }
                }
            });
            this.graph.addCell(pin);
        }
        
        // 右侧引脚
        for (let i = 0; i < 12; i++) {
            const y = centerY - 50 + 17 + i * pinSpacing;
            const pin = new joint.shapes.standard.Rectangle({
                position: { x: centerX + 50+1, y: y },
                size: { width: pinLength, height: 2 },
                attrs: {
                    body: {
                        stroke: '#D4D4D4',
                        strokeWidth: 2,
                        fill: '#c0c0c0'
                    }
                }
            });
            this.graph.addCell(pin);
        }
    }
    
	 /**
	 * 绘制左侧引脚
	 */
drawLeftPins(x0,y0) {
    try {
        const leftPins = [
            { number: 1, name: 'GP0', type: 'gpio' },
            { number: 2, name: 'GP1', type: 'gpio' },
            { number: 3, name: 'GND', type: 'ground' },
            { number: 4, name: 'GP2', type: 'power' },
            { number: 5, name: 'GP3', type: 'power' },
            { number: 6, name: 'GP4', type: 'power' },
            { number: 7, name: 'GP5', type: 'power' },
            { number: 8, name: 'GND', type: 'ground' },
            { number: 9, name: 'GP6', type: 'power' },
            { number: 10, name: 'GP7', type: 'power' },
            { number: 11, name: 'GP8', type: 'power' },
            { number: 12, name: 'GP9', type: 'power' },
            { number: 13, name: 'GND', type: 'ground' },
            { number: 14, name: 'GP10', type: 'gpio' },
            { number: 15, name: 'GP11', type: 'gpio' },
            { number: 16, name: 'GP12', type: 'gpio' },
            { number: 17, name: 'GP13', type: 'gpio' },
            { number: 18, name: 'GND', type: 'ground' },
            { number: 19, name: 'GP14', type: 'gpio' },
            { number: 20, name: 'GP15', type: 'gpio' }
        ];
        console.log("开始绘制左侧引脚...");
        const pinWidth = 20;
   	const pinHeight = 8;
        leftPins.forEach((pin, index) => {
            const y = y0 + 31.5 -8 + index * 23;
            const pinLine = new joint.shapes.standard.Rectangle({
                position: { x: (x0-60), y: y },
                size: { width: 60, height: 16 },
                attrs: {
                    body: {
                        fill: '#aaaaaa',
                        stroke: '#000000',
                        strokeWidth: 1.5,            
                        strokeLinecap: 'round',
                        rx: 1,
                	 ry: 1
                    }                   
                }
            });
            this.graph.addCell(pinLine); 		
 		const nameLabel = new joint.shapes.basic.Text({
                position: { x: (x0-30), y: (y+7) },
                size: { width: 40, height: 15 },
                attrs: {
                    text: {
                        text: pin.name,
                        'font-size': 10,
                        'font-family': 'Arial, sans-serif',
                        'font-weight': 'bold',
                        fill: '#000000',
                        'ref': '.', 
                        'ref-x': 0.5,
                        'ref-y': 0.5,
                        'y-alignment': 'middle',
                        'x-alignment': 'middle'
                    }
                }
            });            
            this.graph.addCell(nameLabel);
            });
        
        this.addLog(`✅ 左侧引脚绘制完成 (${leftPins.length}个引脚)`);
        
    } catch (error) {
        console.error("左侧引脚绘制错误:", error);
        this.addLog("❌ 左侧引脚绘制失败: " + error.message);
    }
}
	
    /**
     * 绘制右侧引脚
     */
    drawRightPins(x0,y0) {
        try {
            // 根据实际引脚图定义右侧引脚
            const rightPins = [
                { number: 40, name: 'VBS', type: 'power' },
                { number: 39, name: 'VSYS', type: 'power' },
                { number: 38, name: 'GND', type: 'ground' },
                { number: 37, name: '3V3_EN', type: 'power' },
                { number: 36, name: '3V3(OUT)', type: 'power' },
                { number: 35, name: 'Boot', type: 'nc' },
                { number: 34, name: 'Audio_Out', type: 'nc' },
                { number: 33, name: 'GND', type: 'ground' },
                { number: 32, name: 'GP27', type: 'adc' },
                { number: 31, name: 'GP26', type: 'adc' },
                { number: 30, name: 'RUN', type: 'special' },
                { number: 29, name: 'GP22', type: 'power' },
                { number: 28, name: 'GND', type: 'ground' },
                { number: 27, name: 'GP21', type: 'gpio' },
                { number: 26, name: 'GP20', type: 'gpio' },
                { number: 25, name: 'GP19', type: 'gpio' },
                { number: 24, name: 'GP18', type: 'gpio' },
                { number: 23, name: 'GND', type: 'ground' },
                { number: 22, name: 'GP17', type: 'gpio' },
                { number: 21, name: 'GP16', type: 'gpio' }
            ];

            console.log("开始绘制右侧引脚...");
            const pinWidth = 20;
   	    const pinHeight = 8;   
   	    rightPins.forEach((pin, index) => {
		    const y = y0 + 31.5 - 8 + index * 23;   
		    const pinLine = new joint.shapes.standard.Rectangle({
		        position: { x: (x0+300), y: y },
		        size: { width: 60, height: 16 },
		        attrs: {
		            body: {
		                stroke: '#000000',
		                strokeWidth: 1.5,
		                fill: '#aaaaaa',
		                strokeLinecap: 'round',
		                rx: 1,
                		 ry: 1
		            }  		                       
		        }
		    });
		    this.graph.addCell(pinLine);
                // 引脚名称标签
	    
		    const nameLabel = new joint.shapes.basic.Text({
                position: { x: (x0+325), y: (y+7) },
                size: { width: 40, height: 15 },
                attrs: {
                    text: {
                        text: pin.name,
                        'font-size': 10,
                        'font-family': 'Arial, sans-serif',
                        'font-weight': 'bold',
                        fill: '#000000',
                        'ref': '.', // 在 3.4.2 中可能需要这个引用
                        'ref-x': 0.5,
                        'ref-y': 0.5,
                        'y-alignment': 'middle',
                        'x-alignment': 'middle'
                    }
                }
            });            
            this.graph.addCell(nameLabel);
                });         
            this.addLog(`✅ 右侧引脚绘制完成 (${rightPins.length}个引脚)`);
            
        } catch (error) {
            console.error("右侧引脚绘制错误:", error);
            this.addLog("❌ 右侧引脚绘制失败: " + error.message);
        }
    }

createCamSocket(x, y) {
    const camBodySymbol = 
        "M 0,0 L 30,0 " +
        "L 30,12 " + 
        "L 34,8 " +
        "L 186,8 " +
        "L 190,12 " +
        "L 190,0 " +
        "L 220,0 " +
        "L 220,40 " +
        "L 190,40 " +
        "L 190,30 " +
        "L 30,30 " +
        "L 30,40 " +
        "L 0,40 " +
        "L 0,0 " +
        "Z";
    const camInnerSymbol = 
        "M 0,0 L 30,0 " +
        "L 30,12 " +
        "L 190,12 " +
        "L 190,0 " +
        "L 220,0 " +
        "L 220,28 " +
        "L 190,28 " +
        "L 0,28 " +
        "L 0,0 " +
        "Z";
                
    const camBody = new joint.shapes.standard.Path({
        position: { x: x+105, y: y-35 },
        size: { width: 220, height: 40 },
        markup: [{
            tagName: 'path',
            selector: 'path'
        }],
        attrs: {
            path: {
                d: camBodySymbol,  // 应用拼接的路径字符串
                fill: '#dddddd',
                stroke: '#eeeeee',
                strokeWidth: 2,
                strokeLinecap: 'round',
                strokeLinejoin: 'round'
            }
        }
    });
    this.graph.addCell(camBody);

	const camInner = new joint.shapes.standard.Path({
		position: { x: x+105, y: y - 30 },  // 与外壳偏移对齐
		size: { width: 220, height: 30 },
		markup: [{
		    tagName: 'path',
		    selector: 'path'
		}],
		attrs: {
		    path: {
		        d: camInnerSymbol,  // 应用内部路径
		        fill: '#000000',
		        stroke: '#333333',
		        strokeWidth: 1
		    }
		}
	    });
	    this.graph.addCell(camInner);
	    
    // 绘制引脚（循环生成多个小矩形模拟引脚）
    const pinCount = 12; // 引脚数量
    const pinWidth = 2;  // 单个引脚宽度
    const pinSpacing = 12; // 引脚间距
    const startX = x + 138; // 引脚起始x坐标（基于画布绝对位置）
    const pinY = y -20;   // 引脚y坐标

    for (let i = 0; i < pinCount; i++) {
        const pinX = startX + i * (pinWidth + pinSpacing);
        const pin = new joint.shapes.standard.Rectangle({
            position: { x: pinX, y: pinY },
            size: { width: pinWidth, height: 2 },
            attrs: {
                rect: {
                    fill: '#000000',
                    stroke: '#000000'
                }
            }
        });
        this.graph.addCell(pin);
    }

    // 标签
    const label = new joint.shapes.basic.Text({
        position: { x: x +180, y: y - 50 },
        size: { width: 80, height: 20 },
        attrs: {
            text: {
                text: 'CAM SOCKET',
                'fontSize': 12,
                'fill': '#ffffff'
            }    
        }
    });
    this.graph.addCell(label);
    this.components.camSocket = camBody;
}
 
 /**
     * 绘制真实的USB Type-C接口
     */
    drawRealUSBC(x, y) {
        // USB-C接口外壳
        const USBCSymbol = 
        "M 0,0 L 0,90 " +
        "L 25,90 " +
        "L 30,85 " +
        "L 60,85 " +
        "L 65,90 " +
        "L 90,90 " +
        "L 90,0 " +
        "L 0,0 " +
        "Z";      

        const usbBody = new joint.shapes.standard.Path({
            position: { x: x - 220, y: y - 200 },
            size: { width: 120, height: 120 },
            markup: [{
            tagName: 'path',
            selector: 'path'
        }],
            attrs: {
                path: {
                    d: USBCSymbol,
                    fill: '#dddddd',
                    stroke: '#000000',
                    strokeWidth: 1.5,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round'
                }
            }
        });
        this.graph.addCell(usbBody);
        
        // USB-C接口内部
        for (let i = 0; i < 9; i++) {
            const x1 = x -218 + 9 + i * 8;
            const usbInner = new joint.shapes.standard.Rectangle({
                position: { x: x1, y: (i==1||i==7)?y-116:y-110  },
                size: { width: 2, height: (i==1||i==7)?9:3 },
                attrs: {
                    body: {                        
                        stroke: '#aaaaaa',
                        strokeWidth: 2,
                        fill: '#aaaaaa'
                    }
                }
            });
            this.graph.addCell(usbInner);
        }
    
        for(let j=0;j<2;j++){
        	const x2=x-228+j*98;
		for (let i = 0; i < 2; i++) {
		    const y1=y-190+i*40;
		    const usbSide = new joint.shapes.standard.Rectangle({
		        position: { x: x2, y: y1   },
		        size: { width: 8, height: 20 },
		        attrs: {
		            body: {                        
		                stroke: '#999999',
		                strokeWidth: 2,
		                fill: '#999999'
		            }
		        }
		    });
		    this.graph.addCell(usbSide);
		}	
        }
        // 标签
        const label = new joint.shapes.basic.Text({
            position: { x: x - 215, y: y - 165 },
            size: { width: 80, height: 20 },
            attrs: {
                text: {
                    text: 'USB TYPE-C',
                    'fontSize': 12,
                    'fontFamily': 'Arial, sans-serif',
                    fill: '#ffffff'
                }
            }
        });
        this.graph.addCell(label);
        
        this.components.usbC = usbBody;
    }

  /**
     * 绘制真实的LED指示灯
     */
    drawRealLED(x, y, gpioPin) {
        // LED底座
        const ledBase = new joint.shapes.standard.Rectangle({
            position: { x: x -10 , y: y -14 },
            size: { width: 20, height: 30 },
            attrs: {
                body: {
                    fill: '#777777',
                    stroke: '#000000',
                    strokeWidth: 1
                }
            }
        });
        this.graph.addCell(ledBase);
        
        // LED发光部分
        const ledLight = new joint.shapes.standard.Ellipse({
            position: { x: x - 6, y: y - 6 },
            size: { width: 12, height: 12 },
            attrs: {
                body: {
                    fill: '#ff4444', // 红色LED
                    stroke: '#cc0000',
                    strokeWidth: 1,
                    filter: 'url(#glowFilter)'
                }
            }
        });
        this.graph.addCell(ledLight);
        
        // 标签
        const label = new joint.shapes.basic.Text({
            position: { x: x - 15, y: y + 20 },
            size: { width: 30, height: 15 },
            attrs: {
                text: {
                    text: `${gpioPin}`,
                    'fontSize': 12,
                    'fontFamily': 'Arial, sans-serif',
                    'fill': '#ffffff'
                }
            }
        });
        this.graph.addCell(label);
          if (!this.components.leds) {
        this.components.leds = {};
    }
    this.components.leds[gpioPin] = ledLight;  // 注册板载LED
    
    this.components.boardLed = ledLight;  // 同时保存为boardLed引用
    }
 
 /**
     * 绘制TF Socket (MicroSD卡槽)
     */
    drawTFSocket(x, y) {
        // TF Socket 主体
        const tfBody = new joint.shapes.standard.Rectangle({
            position: { x: x+120, y: y+80 },
            size: { width: 120, height: 25 },
            attrs: {
                body: {
                    fill: '#2c2c2c',
                    stroke: '#000000',
                    strokeWidth: 1,
                    rx: 3,
                    ry: 3
                }
            }
        });
        this.graph.addCell(tfBody);
        
        // TF Socket 插槽
        const tfSlot = new joint.shapes.standard.Rectangle({
            position: { x: x + 130, y: y + 85 },
            size: { width: 100, height: 15 },
            attrs: {
                body: {
                    fill: '#1a1a1a',
                    stroke: '#000000',
                    strokeWidth: 1
                }
            }
        });
        this.graph.addCell(tfSlot);
        
        // 接触点区域
        const contacts = new joint.shapes.standard.Rectangle({
            position: { x: x + 135, y: y + 88 },
            size: { width: 90, height: 9 },
            attrs: {
                body: {
                    fill: '#4a4a4a',
                    stroke: '#000000',
                    strokeWidth: 0.5
                }
            }
        });
        this.graph.addCell(contacts);
        
        // 标签
        const label = new joint.shapes.basic.Text({
            position: { x: x + 150, y: y + 110 },
            size: { width: 60, height: 15 },
            attrs: {
                text: {
                    text: 'TF Socket',
                    'fontSize': 12,
                    'fontFamily': 'Arial, sans-serif',
                    fill: '#ffffff'
                }
            }
        });
        this.graph.addCell(label);        
        this.components.tfSocket = tfBody;
    }
 
    /**
     * 创建LED元件
     */
    createLED(id, x, y, gpioPin,flag) {
    let ledSymbol;
    	if (flag==1){ 		  
             ledSymbol = "M 5,20 L 30,20 " +  // 左侧引脚
                     "M 30,20 L 30,10 L 45,20 L 30,30 Z " +  // 三角形部分（Z 闭合）
                     "M 45,20 L 65,20" +
                     "M 45,20 L 45,10" +
                     "M 45,20 L 45,30";}  // 右侧引脚
        else if(flag==0){
            ledSymbol = "M 5,20 L 30,20 " +  // 左侧引脚
                     "M 30,20 L 45,10 L 45,30 L 30,20 Z " +  // 三角形部分（Z 闭合）
                     "M 30,20 L 30,10" +
                     "M 30,20 L 30,30" +
                     "M 45,20 L 65,20"; } // 右侧引脚
        
        const led = new joint.shapes.standard.Path({
            id:id,
            position: { x: x, y: y },
            size: { width: 80, height: 50 },
            markup: [{
                tagName: 'path',
                selector: 'path'
            }],
            attrs: {
                path: {
                    d: ledSymbol,  
                    stroke: '#000000',
                    strokeWidth: 2,
                    fill: '#ff4444',
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round'
                }
            }
        });
        this.graph.addCell(led);
        
        // 存储LED元件引用
         if (!this.components.leds) {
        this.components.leds = {};
    }
    this.components.leds[gpioPin] = led;
        return led;
    }
    
	/**
	 * 创建按钮元件
	 */
	createButton(id, x, y, gpioPin) {
	    const button = new joint.shapes.standard.Rectangle({
		id: id,
		position: { x: x, y: y },
		size: { width: 50, height: 25 },
		attrs: {
		    body: {
		        fill: '#f5f5f5', // 按钮背景色
		        stroke: '#000000', // 边框颜色
		        strokeWidth: 2,
		        rx: 5, // 圆角半径
		        ry: 5  // 圆角半径
		    },
		    label: {
		        text: 'BUTTON', // 按钮文本
		        fill: '#000000',
		        fontSize: 10,
		        fontFamily: 'Arial',
		        refY: '50%',
		        refY2: -6, // 垂直居中调整
		        textAnchor: 'middle',
		        textVerticalAnchor: 'middle'
		    }
		}
	    });
	    this.graph.addCell(button);
	    return button;
	}

    /**
     * 绑定事件处理
     */
    bindEvents() {
        console.log("绑定事件处理...");
        
        // 绑定控制按钮事件
        const startBtn = document.getElementById('start-simulation');
        const resetBtn = document.getElementById('reset-simulation');
        const helpBtn = document.getElementById('help-btn');

        if (startBtn) {
            startBtn.addEventListener('click', () => {
                this.startSimulation();
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                this.resetSimulation();
            });
        }

        if (helpBtn) {
            helpBtn.addEventListener('click', () => {
                this.showHelp();
            });
        }

        // 绑定PCB元件点击事件
        if (this.paper) {
            this.paper.on('element:pointerclick', (elementView, evt) => {
                const element = elementView.model;
                this.showComponentInfo(element);
            });

            // 按钮交互
            this.paper.on('element:pointerdown', (elementView, evt) => {
                const element = elementView.model;
                if (element.id === 'button1') {
                    this.handleButtonPress();
                }
            });

            this.paper.on('element:pointerup', (elementView, evt) => {
                const element = elementView.model;
                if (element.id === 'button1') {
                    this.handleButtonRelease();
                }
            });
        }
        
        this.addLog("事件绑定完成");
    }

    /**
 	* 处理按钮按下
 	*/
handleButtonPress() {
    try {
        this.addLog("🔘 按钮按下");        
        
        // 发送到后端
        if (this.socket && this.socket.connected) {
            this.socket.emit('component_interaction', {
                component: 'button1',
                action: 'press',
                pin: 'GP12'
            });
        } else {
            this.addLog("⚠️ Socket未连接，仅前端模拟");
        }        
        
    } catch (error) {
        console.error("按钮按下处理错误:", error);
        this.addLog("❌ 按钮按下处理失败");
    }
}

/**
 * 处理按钮释放
 */
handleButtonRelease() {
    try {
        this.addLog("🔘 按钮释放");
        
        // 发送到后端
        if (this.socket && this.socket.connected) {
            this.socket.emit('component_interaction', {
                component: 'button1',
                action: 'release',
                pin: 'GP12'
            });
        } else {
            this.addLog("⚠️ Socket未连接，仅前端模拟");
        }

    } catch (error) {
        console.error("按钮释放处理错误:", error);
        this.addLog("❌ 按钮释放处理失败");
    }
}

    /**
     * 启动模拟
     */
    startSimulation() {
        this.addLog("🚀 启动QEMU模拟...");
        if (this.socket) {
            this.socket.emit('start_simulation');
        } else {
            this.addLog("❌ Socket未连接，无法启动模拟");
        }
    }

    /**
     * 重置模拟
     */
    resetSimulation() {
        this.addLog("🔄 重置模拟...");
        // 重新绘制原理图
        this.drawMilkvDuoSchematic();
        
        if (this.socket) {
            this.socket.emit('reset_simulation');
        }
    }

    /**
     * 显示帮助信息
     */
    showHelp() {
        this.addLog("=== 使用帮助 ===");
        this.addLog("1. 点击'启动QEMU模拟'开始仿真");
        this.addLog("2. 点击PCB上的按钮元件进行交互");
        this.addLog("3. 观察LED状态变化");
        this.addLog("4. 查看右侧信号状态和系统日志");
    }

 /**
 * 更新硬件状态 - 完整版本
 */
updateHardwareState(stateData) {
    console.log('硬件状态更新:', stateData);
    
    if (stateData.type === 'gpio') {
        const pin = stateData.pin;
        const state = stateData.state;
        
        // 更新状态显示
        this.updateGPIOStateDisplay(pin, state);
        
        // 更新LED视觉状态
         if (pin === 'GP25') {
            this.updateBoardLED(state);
        } else {
            // 其他LED使用统一方法
            this.updateLEDVisualState(pin, state);
        }
        // 记录状态变化
        this.addLog(`🔌 ${pin} 状态: ${state}`);
    }
}

/**
 * 更新GPIO状态显示
 */
updateGPIOStateDisplay(pin, state) {
    const stateElement = document.getElementById(`${pin.toLowerCase()}-state`);
    if (stateElement) {
        stateElement.textContent = state;
        stateElement.className = `signal-value ${state.toLowerCase()}`;
    }
}

/**
 * 更新LED视觉状态 - 统一方法
 */
updateLEDVisualState(pin, state) {
    // 使用统一的LED更新方法
    this.updateLEDByPin(pin, state);
}

/**
 * 根据引脚编号更新LED状态 - 统一方法
 */
updateLEDByPin(pin, state) {
    try {
        // 检查是否存在该引脚的LED组件
        if (this.components.leds && this.components.leds[pin]) {
            const ledComponent = this.components.leds[pin];
            
            if (state === 'HIGH') {
                // 高电平 - 绿色发光
                ledComponent.attr('path/fill', '#44ff44');
                ledComponent.attr('body/stroke', '#000000');
                console.log(`💚 ${pin} LED 点亮 (绿色)`);
            } else {
                // 低电平 - 红色
                ledComponent.attr('path/fill', '#ff4444');
                ledComponent.attr('path/stroke', '#000000');
                console.log(`🔴 ${pin} LED 熄灭 (红色)`);
            }
            return true;
        } else {
            console.warn(`⚠️ 未找到引脚 ${pin} 对应的LED组件`);
            return false;
        }
    } catch (error) {
        console.error(`❌ 更新LED ${pin} 状态失败:`, error);
        return false;
    }
       
}
/**
 * 更新板载LED (GP25)
 */
updateBoardLED(state) {
    if (this.components.boardLed) {
        if (state === 'HIGH') {
            // 高电平 - 绿色发光
            this.components.boardLed.attr('body/fill', '#44ff44');
            this.components.boardLed.attr('body/stroke', '#22cc22');
        } else {
            // 低电平 - 红色
            this.components.boardLed.attr('body/fill', '#ff4444');
            this.components.boardLed.attr('body/stroke', '#cc0000');
        }
    }
}


    /**
     * 显示元件信息
     */
    showComponentInfo(element) {
        const infoPanel = document.getElementById('component-info');
        if (!infoPanel) return;

        const elementId = element.id || 'unknown';
        const label = element.attributes.attrs.label?.text || '未知元件';
        
        let infoHtml = `
            <h4>${elementId.toUpperCase()}</h4>
            <p><strong>类型:</strong> ${label}</p>
            <p><strong>位置:</strong> (${element.attributes.position.x}, ${element.attributes.position.y})</p>
        `;
        
        infoPanel.innerHTML = infoHtml;
        this.addLog(`查看了元件: ${elementId}`);
    }

    /**
     * 添加系统日志
     */
    addLog(message) {
        const logContainer = document.getElementById('system-log');
        if (!logContainer) {
            console.log("Log:", message);
            return;
        }

        const timestamp = new Date().toLocaleTimeString();
        const logEntry = document.createElement('div');
        logEntry.className = 'log-entry';
        logEntry.innerHTML = `<span style="color: #888;">[${timestamp}]</span> ${message}`;
        
        logContainer.appendChild(logEntry);
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    /**
     * 更新后端连接状态
     */
    updateBackendStatus(status) {
        const element = document.getElementById('backend-status');
        if (element) {
            element.textContent = status === 'connected' ? '已连接' : '断开';
            element.className = status === 'connected' ? 'status-online' : 'status-offline';
        }
    }

    /**
     * 更新QEMU状态
     */
    updateQEMUStatus(status) {
        const element = document.getElementById('qemu-status');
        if (element) {
            element.textContent = status;
            element.className = status === 'started' ? 'status-online' : 'status-offline';
        }
    }

    /**
     * 测试连接功能
     */
    testConnection() {
        this.addLog("测试后端连接...");
        
        // 尝试通过HTTP测试连接
        fetch('/health')
            .then(response => {
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                return response.json();
            })
            .then(data => {
                this.addLog(`✅ 后端健康状态: ${data.status}`);
                this.addLog(`✅ 服务: ${data.service}`);
            })
            .catch(error => {
                this.addLog(`❌ 健康检查失败: ${error.message}`);
            });
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    console.log("DOM加载完成，初始化PCB原理图...");
    
    // 添加加载状态
    const logContainer = document.getElementById('system-log');
    if (logContainer) {
        logContainer.innerHTML = '<div class="log-entry">正在初始化PCB原理图模拟器...</div>';
    }
    
    try {
        window.pcbSchematic = new PCBSchematic();
        console.log("PCB原理图模拟器启动成功");
        
        // 3秒后测试连接
        setTimeout(() => {
            if (window.pcbSchematic && window.pcbSchematic.testConnection) {
                window.pcbSchematic.testConnection();
            }
        }, 3000);
        
    } catch (error) {
        console.error("PCB原理图初始化失败:", error);
        if (logContainer) {
            logContainer.innerHTML = `<div style="color: red;">初始化失败: ${error.message}</div>`;
        }
    }
});

// 监听编译结果
socket.on('compilation_result', (data) => {
    const outputElement = document.getElementById('output');
    if (data.success) {
        outputElement.innerText = `编译成功: ${data.message}`;
    } else {
        outputElement.innerText = `编译失败: ${data.message}`;
    }
});

// 监听运行结果
socket.on('run_result', (data) => {
    const outputElement = document.getElementById('output');
    if (data.success) {
        outputElement.innerText = `运行成功: ${data.message}`;
    } else {
        outputElement.innerText = `运行失败: ${data.message}`;
    }
});

// 绑定编译按钮事件
document.getElementById('compile-btn').addEventListener('click', async () => {
    const code = document.getElementById('user-code').value;
    const response = await fetch('/api/compile', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code })
    });
    const result = await response.json();
    if (result.success) {
        document.getElementById('output').innerText = `编译成功: ${result.message}`;
    } else {
        document.getElementById('output').innerText = `编译失败: ${result.message}`;
    }
});

// 绑定运行按钮事件
document.getElementById('run-btn').addEventListener('click', async () => {
    const response = await fetch('/api/run', {
        method: 'POST',
    });
    const result = await response.json();
    if (result.success) {
        document.getElementById('output').innerText = `运行成功: ${result.message}`;
    } else {
        document.getElementById('output').innerText = `运行失败: ${result.message}`;
    }
});

function compileUserCode() {
    const code = document.getElementById('user-code').value;
    fetch('/api/compile_user_code', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code })
    })
    .then(response => response.json())
    .then(result => {
        if (result.success) {
            document.getElementById('output').innerText = `编译成功: ${result.message}`;
        } else {
            document.getElementById('output').innerText = `编译失败: ${result.message}`;
        }
    })
    .catch(error => {
        document.getElementById('output').innerText = `发生错误: ${error.message}`;
    });
}

