import React, { useState, useCallback, useEffect } from 'react';
import imageCompression from 'browser-image-compression';
import { Header } from './components/Header';
import { ImageUploader } from './components/ImageUploader';
import { FloorSelector } from './components/FloorSelector';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';
import { AdminPanel } from './components/AdminPanel';
import { Spinner } from './components/Spinner';
import { PasswordPrompt } from './components/PasswordPrompt';
import { useFloorOptions } from './hooks/useFloorOptions';
import { generateFloorImage } from './services/gemini';
import { sha256 } from './services/utils';
import { CUSTOM_PASSWORD_HASH_KEY, DEFAULT_ADMIN_PASSWORD_HASH, PROSPECT_USAGE_LIMIT, PROSPECT_USAGE_COUNT_KEY } from './constants';
import type { FloorOption } from './types';

const App: React.FC = () => {
    const [isAdminVisible, setIsAdminVisible] = useState(false);
    const [userImage, setUserImage] = useState<File | null>(null);
    const [userImagePreview, setUserImagePreview] = useState<string | null>(null);
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isCompressing, setIsCompressing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isPasswordPromptVisible, setIsPasswordPromptVisible] = useState(false);
    const [usageCount, setUsageCount] = useState(0);

    const { floorOptions, addFloorOption, deleteFloorOption, loading: floorsLoading } = useFloorOptions();
    
    useEffect(() => {
        try {
            const storedCount = localStorage.getItem(PROSPECT_USAGE_COUNT_KEY);
            setUsageCount(storedCount ? parseInt(storedCount, 10) : 0);
        } catch (e) {
            console.error("Could not read usage count from localStorage", e);
            setUsageCount(0);
        }
    }, []);

    const handleImageUpload = async (file: File) => {
        setIsCompressing(true);
        setError(null);
        setGeneratedImage(null); // Clear previous results

        try {
            console.log(`Original file size: ${(file.size / 1024 / 1024).toFixed(2)} MB`);

            const options = {
                maxSizeMB: 1.5,
                maxWidthOrHeight: 1920,
                useWebWorker: true,
            };

            const compressedFile = await imageCompression(file, options);
            console.log(`Compressed file size: ${(compressedFile.size / 1024 / 1024).toFixed(2)} MB`);
            
            if (userImagePreview) {
                URL.revokeObjectURL(userImagePreview);
            }
            setUserImage(compressedFile);
            setUserImagePreview(URL.createObjectURL(compressedFile));
        } catch (err) {
            console.error('Image compression failed:', err);
            setError('Failed to process image. Please try a different one.');
             if (userImagePreview) {
                URL.revokeObjectURL(userImagePreview);
            }
            setUserImage(file); // Fallback to original file
            setUserImagePreview(URL.createObjectURL(file));
        } finally {
            setIsCompressing(false);
        }
    };

    const handleFloorSelect = useCallback(async (floor: FloorOption) => {
        if (!userImage) {
            setError('Please upload an image of your room first.');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        if (!isAuthenticated && usageCount >= PROSPECT_USAGE_LIMIT) {
            setError("You've reached your demo limit.");
            return;
        }
        
        setIsLoading(true);
        setError(null);

        try {
            const result = await generateFloorImage(userImage, floor.image);
            setGeneratedImage(result);
            if (!isAuthenticated) {
                const newCount = usageCount + 1;
                setUsageCount(newCount);
                localStorage.setItem(PROSPECT_USAGE_COUNT_KEY, String(newCount));
            }
        } catch (err) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'An unknown error occurred during image generation.');
        } finally {
            setIsLoading(false);
        }
    }, [userImage, isAuthenticated, usageCount]);

    const handleAdminToggle = () => {
        if (isAuthenticated) {
            setIsAdminVisible(!isAdminVisible);
        } else {
            setIsPasswordPromptVisible(true);
        }
    };

    const handlePasswordSuccess = () => {
        setIsAuthenticated(true);
        setIsPasswordPromptVisible(false);
        setIsAdminVisible(true);
    };

    const handleChangePassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> => {
        const customHash = localStorage.getItem(CUSTOM_PASSWORD_HASH_KEY);
        const targetHash = customHash || DEFAULT_ADMIN_PASSWORD_HASH;

        const currentPasswordHash = await sha256(currentPassword);
        if (currentPasswordHash !== targetHash) {
            return { success: false, message: "Current password is not correct." };
        }

        const newPasswordHash = await sha256(newPassword);
        localStorage.setItem(CUSTOM_PASSWORD_HASH_KEY, newPasswordHash);
        
        return { success: true, message: "Password updated successfully." };
    };
    
    const isUsageLimited = usageCount >= PROSPECT_USAGE_LIMIT;

    return (
        <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
            <Header onAdminToggle={handleAdminToggle} />
            
            <main className="p-4 md:p-8 max-w-4xl mx-auto">
                <div className="space-y-8">
                    <div className="text-center p-6 bg-gray-800/50 rounded-2xl shadow-lg border border-gray-700">
                        <h2 className="text-2xl md:text-3xl font-bold text-teal-400 mb-2">Visualize Your New Floor in Seconds</h2>
                        <p className="text-gray-400">1. Upload a photo of your room. 2. Pick a floor style. 3. Let AI do the magic before we do it for real!</p>
                    </div>

                    {error && (
                        <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg text-center" role="alert">
                            <p>{error}</p>
                        </div>
                    )}

                    <ImageUploader onImageUpload={handleImageUpload} preview={userImagePreview} isCompressing={isCompressing} />

                    {isLoading && !generatedImage && userImage && (
                        <div className="flex flex-col items-center justify-center p-10 bg-gray-800 rounded-2xl shadow-lg">
                           <Spinner />
                           <p className="mt-4 text-teal-400 animate-pulse">Generating your new floor... this may take a moment.</p>
                        </div>
                    )}

                    {generatedImage && userImagePreview && (
                        <BeforeAfterSlider
                            beforeImage={userImagePreview}
                            afterImage={generatedImage}
                            isLoading={isLoading}
                        />
                    )}

                    {userImage && (
                        <FloorSelector 
                            floorOptions={floorOptions} 
                            onSelect={handleFloorSelect}
                            isLoading={isLoading}
                            isFloorsLoading={floorsLoading}
                            isAuthenticated={isAuthenticated}
                            isUsageLimited={isUsageLimited}
                        />
                    )}
                </div>
            </main>

            <AdminPanel
                isVisible={isAdminVisible}
                onClose={() => setIsAdminVisible(false)}
                floorOptions={floorOptions}
                onAddFloor={addFloorOption}
                onDeleteFloor={deleteFloorOption}
                onChangePassword={handleChangePassword}
            />

            <PasswordPrompt
                isVisible={isPasswordPromptVisible}
                onClose={() => setIsPasswordPromptVisible(false)}
                onSuccess={handlePasswordSuccess}
            />
        </div>
    );
};

export default App;
