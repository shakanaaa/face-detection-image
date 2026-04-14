document.addEventListener('DOMContentLoaded', () => {
    const video = document.getElementById('video');
    const canvas = document.getElementById('canvas');
    const overlayContainer = document.getElementById('overlay-container');
    const startBtn = document.getElementById('start-btn');
    const stopBtn = document.getElementById('stop-btn');
    const statusEl = document.getElementById('status');
    const conditionsEl = document.getElementById('conditions');
    const previewImage = document.getElementById('preview-image');
    
    const ctx = canvas.getContext('2d');
    let faceMesh;
    let camera;
    let isDetecting = false;
    let faceDetected = false;
    let lastFacePosition = null;
    let currentImage = null;
    
    // Path ke gambar overlay - gunakan path relatif
    const overlayImages = {
        image1: './assets/overlay-images/image1.jpg',
        image2: './assets/overlay-images/image2.jpg',
        image3: './assets/overlay-images/image3.jpg'
    };
    
    // Fungsi untuk memeriksa apakah gambar ada
    function checkImageExists(url, callback) {
        const img = new Image();
        img.onload = () => callback(true);
        img.onerror = () => callback(false);
        img.src = url;
    }
    
    // Periksa semua gambar saat halaman dimuat
    Object.values(overlayImages).forEach(url => {
        checkImageExists(url, exists => {
            if (!exists) {
                console.error(`Gambar tidak ditemukan: ${url}`);
                // Tampilkan pesan error di UI
                statusEl.textContent = `Error: Gambar tidak ditemukan - ${url.split('/').pop()}`;
            }
        });
    });
    
    // Inisialisasi MediaPipe Face Mesh
    function initializeFaceMesh() {
        faceMesh = new FaceMesh({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
            }
        });
        
        faceMesh.setOptions({
            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });
        
        faceMesh.onResults(onResults);
    }
    
    // Fungsi untuk menangani hasil deteksi
    function onResults(results) {
        // Set ukuran canvas sesuai video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        // Hapus canvas sebelumnya
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];
            faceDetected = true;

            // Deteksi kondisi wajah
            const isStill = checkStillness(landmarks);
            const eyesOpen = checkEyesOpen(landmarks);
            const mouthOpen = checkMouthOpen(landmarks);

            // Update status kondisi
            conditionsEl.textContent = `Diam: ${isStill ? 'Ya' : 'Tidak'}, Mata: ${eyesOpen ? 'Terbuka' : 'Tertutup'}, Mulut: ${mouthOpen ? 'Terbuka' : 'Tertutup'}`;

            // Tentukan gambar overlay berdasarkan kondisi yang disederhanakan
            let selectedImage = null;
            
            // Debug: tampilkan kondisi di console
            console.log(`Kondisi: Diam=${isStill}, Mata=${eyesOpen ? 'Terbuka' : 'Tertutup'}, Mulut=${mouthOpen ? 'Terbuka' : 'Tertutup'}`);

            // Kondisi 1: jika mulut terbuka, tampilkan image2
            if (mouthOpen) {
                selectedImage = overlayImages.image2;
                console.log("Memilih image2 (mulut terbuka)");
            }
            // Kondisi 2: jika mata tertutup, tampilkan image3
            else if (!eyesOpen) {
                selectedImage = overlayImages.image3;
                console.log("Memilih image3 (mata tertutup)");
            }
            // Kondisi 3: untuk semua kondisi lainnya, tampilkan image1
            else {
                selectedImage = overlayImages.image1;
                console.log("Memilih image1 (kondisi normal)");
            }

            // Tampilkan gambar overlay jika kondisi terpenuhi
            if (selectedImage) {
                // Hanya update jika gambar berubah
                if (currentImage !== selectedImage) {
                    currentImage = selectedImage;
                    console.log("Menampilkan gambar:", selectedImage);
                    showOverlayImage(landmarks, selectedImage);
                    
                    // Update preview image tanpa delay
                    previewImage.src = selectedImage;
                    previewImage.style.opacity = 1;
                } else {
                    // Update posisi overlay jika gambar sama
                    updateOverlayPosition(landmarks);
                }
            } else {
                hideOverlayImage();
                currentImage = null;
                
                // Hilangkan preview image tanpa delay
                previewImage.src = '';
                previewImage.style.opacity = 0;
            }
        } else {
            faceDetected = false;
            conditionsEl.textContent = 'Tidak terdeteksi';
            hideOverlayImage();
            currentImage = null;
            
            // Hilangkan preview image tanpa delay
            previewImage.src = '';
            previewImage.style.opacity = 0;
        }
    }
    
    // Fungsi untuk mengecek apakah wajah diam - tanpa counter
    function checkStillness(landmarks) {
        // Menggunakan titik hidung (landmark 1) sebagai referensi
        const noseTip = landmarks[1];
        const currentPosition = {
            x: noseTip.x * canvas.width,
            y: noseTip.y * canvas.height
        };
        
        if (lastFacePosition) {
            const distance = Math.sqrt(
                Math.pow(currentPosition.x - lastFacePosition.x, 2) +
                Math.pow(currentPosition.y - lastFacePosition.y, 2)
            );
            
            // Jika pergerakan kurang dari 5 pixel, dianggap diam
            const isStill = distance < 5;
            lastFacePosition = currentPosition;
            return isStill;
        }
        
        lastFacePosition = currentPosition;
        return false;
    }
    
    // Fungsi untuk mengecek apakah mata terbuka - tanpa counter
    function checkEyesOpen(landmarks) {
        // Menggunakan titik mata kiri (landmark 159 dan 145)
        // dan mata kanan (landmark 386 dan 374)
        
        // Hitung rasio keterbukaan mata
        const leftEyeHeight = Math.abs(landmarks[159].y - landmarks[145].y);
        const rightEyeHeight = Math.abs(landmarks[386].y - landmarks[374].y);
        
        // Jika rasio keterbukaan mata lebih dari 0.02, dianggap terbuka
        return (leftEyeHeight > 0.02 && rightEyeHeight > 0.02);
    }
    
    // Fungsi untuk mengecek apakah mulut terbuka - tanpa counter
    function checkMouthOpen(landmarks) {
        // Menggunakan titik bibir atas (landmark 13) dan bibir bawah (landmark 14)
        const upperLip = landmarks[13];
        const lowerLip = landmarks[14];
        
        // Hitung jarak vertikal antara bibir atas dan bawah
        const mouthOpenDistance = Math.abs(upperLip.y - lowerLip.y);
        
        // Jika jarak lebih dari 0.02, dianggap mulut terbuka
        return (mouthOpenDistance > 0.02);
    }
    
    // Fungsi untuk menampilkan gambar overlay
    function showOverlayImage(landmarks, imagePath) {
        // Hapus semua overlay yang ada
        overlayContainer.innerHTML = '';
        
        // Buat elemen gambar
        const img = document.createElement('img');
        img.src = imagePath;
        img.className = 'overlay-image active'; // Langsung tambahkan class active
        
        // Tambahkan penanganan error
        img.onerror = () => {
            console.error(`Gagal memuat gambar: ${imagePath}`);
            statusEl.textContent = `Error: Gagal memuat gambar - ${imagePath.split('/').pop()}`;
        };
        
        // Hitung posisi dan ukuran wajah
        const faceWidth = Math.abs(landmarks[234].x - landmarks[454].x) * canvas.width;
        const faceHeight = Math.abs(landmarks[10].y - landmarks[152].y) * canvas.height;
        const faceCenterX = (landmarks[1].x * canvas.width);
        const faceCenterY = (landmarks[1].y * canvas.height);
        
        // Atur posisi dan ukuran gambar overlay
        img.style.width = `${faceWidth * 1.2}px`;
        img.style.height = 'auto';
        img.style.left = `${faceCenterX - (faceWidth * 0.6)}px`;
        img.style.top = `${faceCenterY - (faceHeight * 0.6)}px`;
        
        // Tambahkan ke container
        overlayContainer.appendChild(img);
    }
    
    // Fungsi untuk memperbarui posisi overlay tanpa mengganti gambar
    function updateOverlayPosition(landmarks) {
        const overlayImage = overlayContainer.querySelector('.overlay-image');
        if (overlayImage) {
            // Hitung posisi dan ukuran wajah
            const faceWidth = Math.abs(landmarks[234].x - landmarks[454].x) * canvas.width;
            const faceHeight = Math.abs(landmarks[10].y - landmarks[152].y) * canvas.height;
            const faceCenterX = (landmarks[1].x * canvas.width);
            const faceCenterY = (landmarks[1].y * canvas.height);
            
            // Update posisi dan ukuran gambar overlay
            overlayImage.style.width = `${faceWidth * 1.2}px`;
            overlayImage.style.left = `${faceCenterX - (faceWidth * 0.6)}px`;
            overlayImage.style.top = `${faceCenterY - (faceHeight * 0.6)}px`;
        }
    }
    
    // Fungsi untuk menyembunyikan gambar overlay
    function hideOverlayImage() {
        const overlayImage = overlayContainer.querySelector('.overlay-image');
        if (overlayImage) {
            // Hapus langsung tanpa delay
            overlayContainer.removeChild(overlayImage);
        }
    }
    
    // Fungsi untuk memulai deteksi
    function startDetection() {
        if (isDetecting) return;
        if (!faceMesh) {
            statusEl.textContent = 'FaceMesh belum siap!';
            return;
        }
        
        isDetecting = true;
        statusEl.textContent = 'Memulai kamera...';
        startBtn.disabled = true;
        stopBtn.disabled = false;
        
        // Inisialisasi kamera
        camera = new Camera(video, {
            onFrame: async () => {
                if (faceMesh && isDetecting) {
                    await faceMesh.send({ image: video });
                }
            },
            width: 640,
            height: 480
        });
        
        camera.start().then(() => {
            statusEl.textContent = 'Deteksi aktif';
        }).catch(err => {
            console.error('Error starting camera:', err);
            statusEl.textContent = 'Error: ' + err.message;
            isDetecting = false;
            startBtn.disabled = false;
            stopBtn.disabled = true;
        });
    }
    
    // Fungsi untuk menghentikan deteksi
    function stopDetection() {
        if (!isDetecting) return;
        
        isDetecting = false;
        statusEl.textContent = 'Deteksi dihentikan';
        startBtn.disabled = false;
        stopBtn.disabled = true;
        
        if (camera) {
            camera.stop();
        }
        
        // Reset variabel
        faceDetected = false;
        lastFacePosition = null;
        currentImage = null;
        
        // Hapus canvas dan overlay
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        overlayContainer.innerHTML = '';
        
        // Reset preview image
        previewImage.src = '';
        previewImage.style.opacity = 0;
    }
    
    // Event listeners
    startBtn.addEventListener('click', startDetection);
    stopBtn.addEventListener('click', stopDetection);
    
    // Inisialisasi aplikasi
    initializeFaceMesh();
});