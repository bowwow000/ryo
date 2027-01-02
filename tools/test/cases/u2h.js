// 3D の練習 立体 2 を、寸法の表示や点へのスナップを切った設定で: 練習の間は寸法が出て、最後まで進める
process.env.LSC_OFF = '1'; process.argv.splice(2, 9, 's2'); require('../lib/lesson3d.js');
