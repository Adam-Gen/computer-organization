<div align="center">

<img src="assets/favicon.svg" alt="计算机组成原理站点图标" width="64" height="64" />

# 计算机组成原理 · 交互式课程复习平台

零依赖、完全离线的《计算机组成原理》纯静态复习与刷题平台，采用 Apple 动效与交互设计。已严格按复习课考纲精简，涵盖 10 章 4 大模块、73 个核心考点、326 道练习题、254 张课件及习题配图与交互式硬件原理动画实验室。

[![Live Site](https://img.shields.io/badge/GitHub%20Pages-在线访问-0071e3?style=flat-square)](https://adam-gen.github.io/computer-organization/)
[![Validate](https://github.com/Adam-Gen/computer-organization/actions/workflows/ci.yml/badge.svg)](https://github.com/Adam-Gen/computer-organization/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-5856d6?style=flat-square)](LICENSE)
[![Offline Ready](https://img.shields.io/badge/Offline-100%25%20本地运行-1d9a48?style=flat-square)](#快速开始)

[立即在线使用](https://adam-gen.github.io/computer-organization/) · [课程内容统计](#内容统计) · [快速开始](#快速开始)

</div>

## 核心特性

- **严格按复习课大纲精学**：按系统概论、总线与存储 I/O、运算与指令、CPU 与控制单元四条主线整理 73 个核心考点，移除超纲前沿拓展、器件物理细节与非考题型，内置公式卡片、解题步骤、高频易错点与典型结论。
- **326 道练习题与五组专练**：对齐复习课四类考试题型（选择题、简答题、计算题与应用题，不含判断与填空题）。每题只进入一个小节，题库包括 139 道分章课件题、14 道典型例题、28 道复习课题、47 道考点自测单选题和 98 道新增作业题。可按文件、页码和题号查看[课件与章节练习核对表](data/question_coverage.md)。
- **[学习通作业专练](https://adam-gen.github.io/computer-organization/?set=homework)**：支持按五次作业筛选，保留全部 128 道题的原题号、题型和分值。其中 30 道与原题库重合的题目共用原题号和答题记录，在站内搜索“第一次作业第10题”可直达作业原题。详见[作业逐题核对表](data/homework_coverage.md)。
- **交互式动态原理实验室**：内置 6 套复习课核心可交互动画（CPU 指令周期、指令流水线与三大相关、Cache 映射与替换、查询/中断/DMA、Booth 补码一位乘、总线判优）及 IEEE 754 实时编码实验。
- **100% 离线运行**：内置完整 KaTeX 离线字体与样式，零外部 CDN 依赖；通过浏览器 `localStorage` 保存考点掌握度、答题历史、错题本、收藏夹与草稿，支持导出 JSON 备份。

## 内容统计

| 编号 | 章节 | 所属模块 | 核心考点数 | 配套题数 |
| :--- | :--- | :--- | ---: | ---: |
| `ch01` | 第1章 计算机系统概论 | 系统概论 | 6 | 29 |
| `ch02` | 第2章 计算机的发展及应用 | 系统概论 | 4 | 17 |
| `ch03` | 第3章 系统总线 | 总线与存储I/O | 6 | 19 |
| `ch04` | 第4章 存储器 | 总线与存储I/O | 11 | 72 |
| `ch05` | 第5章 输入输出系统 | 总线与存储I/O | 8 | 28 |
| `ch06` | 第6章 计算机的运算方法 | 运算与指令 | 10 | 64 |
| `ch07` | 第7章 指令系统 | 运算与指令 | 8 | 37 |
| `ch08` | 第8章 CPU的结构和功能 | CPU与控制单元 | 7 | 29 |
| `ch09` | 第9章 控制单元的功能 | CPU与控制单元 | 6 | 13 |
| `ch10` | 第10章 控制单元的设计 | CPU与控制单元 | 7 | 18 |
| **合计** | **10 章** | **4 大模块** | **73** | **326** |

- 题型分布：单选题 148、简答题 68、计算与设计题 110。
- 精选专练集：典型例题解析专练（14 题）、考前复习课冲刺集（28 题）、计算与设计必考压轴题（110 题）、选择题 30 分速刷（148 题）、学习通作业专练（128 题）。
- 图像资源：`assets/images/` 下共 254 张课件及习题配图。

## 快速开始

### 1. 在线访问

直接打开 GitHub Pages 站点：<https://adam-gen.github.io/computer-organization/>

### 2. 本地离线运行

下载或克隆本仓库后，直接双击 `index.html` 即可在浏览器中完整使用，无需启动后端服务。

### 3. 校验数据与站点

```bash
node -c markdown.js && node -c animations.js && node -c lab.js && node -c app.js && node -c data/bundle.js
node scripts/test_web.mjs
```
