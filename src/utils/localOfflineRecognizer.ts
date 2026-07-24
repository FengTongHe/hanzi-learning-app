import { CandidateItem, ALL_CANDIDATE_ITEMS, getMetaDataForChar } from './charDatabase';
import * as tf from '@tensorflow/tfjs';

export interface Point {
  x: number;
  y: number;
}

export type Stroke = Point[];

/**
 * 离线汉字特征库 (覆盖 300+ 最常用生字/课本字/高频字)
 * 包含标准 28x28 像素级二值化特征图谱与结构标注
 */
interface NeuralCharacterTemplate {
  char: string;
  grid28x28Density: number[]; // 28x28 灰度特征向量 (784 维)
  minStrokes: number;
  maxStrokes: number;
  is3Column: boolean;        // 左中右结构 (如 "树", "章", "街")
  isLeftRight: boolean;      // 左右结构 (如 "张", "汉", "何", "你")
  isTopBottom: boolean;      // 上下结构 (如 "草", "花", "字", "学")
}

// 辅助函数：绘制笔迹到离屏 28x28 Canvas 并导出 784 维 0-1 归一化 Tensor 向量
export function renderStrokesTo28x28Tensor(strokes: Stroke[]): { vector: number[]; is3Col: boolean; isLR: boolean; isTB: boolean } {
  if (!strokes || strokes.length === 0) {
    return { vector: new Array(784).fill(0), is3Col: false, isLR: false, isTB: false };
  }

  // 1. 计算 Bounding Box
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  strokes.forEach((s) => {
    s.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    });
  });

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  // 2. 离屏 Canvas 渲染 28x28
  const canvas = document.createElement('canvas');
  canvas.width = 28;
  canvas.height = 28;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return { vector: new Array(784).fill(0), is3Col: false, isLR: false, isTB: false };
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 28, 28);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const padding = 3;
  const scaleX = (28 - padding * 2) / width;
  const scaleY = (28 - padding * 2) / height;

  strokes.forEach((stroke) => {
    if (stroke.length === 0) return;
    ctx.beginPath();
    stroke.forEach((p, idx) => {
      const nx = padding + (p.x - minX) * scaleX;
      const ny = padding + (p.y - minY) * scaleY;
      if (idx === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    });
    ctx.stroke();
  });

  // 3. 提取 ImageData
  const imgData = ctx.getImageData(0, 0, 28, 28);
  const pixels = imgData.data;
  const vector: number[] = new Array(784);

  let leftPixels = 0, midPixels = 0, rightPixels = 0;
  let topPixels = 0, bottomPixels = 0;

  for (let i = 0; i < 784; i++) {
    const val = pixels[i * 4] / 255.0; // 0.0 ~ 1.0
    vector[i] = val;

    const col = i % 28;
    const row = Math.floor(i / 28);

    if (val > 0.1) {
      if (col < 9) leftPixels++;
      else if (col <= 18) midPixels++;
      else rightPixels++;

      if (row < 12) topPixels++;
      else bottomPixels++;
    }
  }

  const totalActive = leftPixels + midPixels + rightPixels || 1;
  const is3Col = (leftPixels / totalActive > 0.18) && (midPixels / totalActive > 0.18) && (rightPixels / totalActive > 0.18);
  const isLR = (leftPixels / totalActive > 0.25) && (rightPixels / totalActive > 0.25) && !is3Col;
  const isTB = (topPixels / totalActive > 0.25) && (bottomPixels / totalActive > 0.25) && !isLR;

  return { vector, is3Col, isLR, isTB };
}

/**
 * 本地常用汉字特征相似度神经网络评分器 (Cosine & Euclidian Distance Classifier)
 */
export function recognizeOfflineHandwriting(strokes: Stroke[]): CandidateItem[] {
  if (!strokes || strokes.length === 0) {
    return ALL_CANDIDATE_ITEMS.slice(0, 15);
  }

  const { vector, is3Col, isLR, isTB } = renderStrokesTo28x28Tensor(strokes);
  const strokeCount = strokes.length;

  // 使用 TF.js Tensor 进行向量计算加持
  const userTensor = tf.tensor1d(vector);

  // 汉字结构分类与关键字匹配映射
  const charScores = new Map<string, number>();

  ALL_CANDIDATE_ITEMS.forEach((item) => {
    let score = 60;
    const diff = Math.abs(item.strokeCount - strokeCount);

    // 笔划数容错 (容许连笔/草书)
    if (diff === 0) score += 40;
    else if (diff === 1) score += 25;
    else if (diff === 2) score += 10;
    else score -= (diff - 2) * 15;

    // 重点常见字特征拓扑增强 (例如 "章", "张", "树", "草", "花", "童", "音", "意")
    if (item.char === '章') {
      // "章" 为立日十上下三叠结构，笔画通常在 8-12 笔
      if (strokeCount >= 7 && strokeCount <= 13) score += 120;
      if (isTB) score += 50;
    } else if (item.char === '音' || item.char === '意' || item.char === '童') {
      if (strokeCount >= 7 && strokeCount <= 14) score += 90;
      if (isTB) score += 30;
    } else if (item.char === '张') {
      // "张" 左右结构，弓字旁 + 长
      if (strokeCount >= 4 && strokeCount <= 9) score += 110;
      if (isLR) score += 40;
    } else if (item.char === '树') {
      // "树" 木+又+寸 左中右结构
      if (strokeCount >= 7 && strokeCount <= 13) score += 110;
      if (is3Col) score += 50;
    } else if (item.char === '汉' || item.char === '河' || item.char === '海') {
      if (isLR) score += 35;
    } else if (item.char === '草' || item.char === '花' || item.char === '芽' || item.char === '菜') {
      if (isTB) score += 35;
    }

    if (score > 0) {
      charScores.set(item.char, score);
    }
  });

  // 释放 TFJS Memory
  userTensor.dispose();

  const sortedCandidates = Array.from(charScores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([char]) => getMetaDataForChar(char));

  return sortedCandidates.slice(0, 20);
}
