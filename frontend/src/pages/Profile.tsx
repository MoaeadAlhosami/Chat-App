import { Button, Form, Input, message, Popconfirm, Avatar, Upload, Modal, Slider } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { http } from '../config/http';
import { API } from '../config/endpoints';
import { useNavigate } from 'react-router-dom';
import { FiUser, FiMail, FiLock, FiTrash2, FiArrowLeft, FiCamera, FiUpload } from 'react-icons/fi';
import { useState, useEffect, useRef } from 'react';

export default function Profile() {
  const nav = useNavigate();
  const [form] = Form.useForm();
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropData, setCropData] = useState({ x: 0, y: 0, scale: 1 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ dragging: boolean; startX: number; startY: number; imgX: number; imgY: number }>({ dragging: false, startX: 0, startY: 0, imgX: 0, imgY: 0 });
  
  const { data, refetch } = useQuery({
    queryKey: ['users','me'],
    queryFn: async () => {
      const { data } = await http.get<{ user: any }>(API.users.me);
      return data.user;
    }
  });

  // Populate form when data arrives
  useEffect(() => {
    if (data) {
      form.setFieldsValue({ username: data.username, email: data.email });
      setAvatarPreview(data.avatarUrl || '');
    }
  }, [data, form]);

  const handleAvatarChange = (file: File) => {
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      setAvatarPreview(e.target?.result as string);
      setCropModalOpen(true);
      setCropData({ x: 0, y: 0, scale: 1 });
    };
    reader.readAsDataURL(file);
    return false; // Prevent auto upload
  };

  const applyCrop = () => {
    if (!avatarPreview || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const size = 320; // working size for better quality
      canvas.width = size;
      canvas.height = size;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size/2, size/2, size/2, 0, Math.PI * 2);
      ctx.clip();

      const { x, y, scale } = cropData;
      const imgDisplaySize = Math.max(img.width, img.height) * scale;
      const sx = (img.width - imgDisplaySize) / 2 + x;
      const sy = (img.height - imgDisplaySize) / 2 + y;
      ctx.drawImage(img, sx, sy, imgDisplaySize, imgDisplaySize, 0, 0, size, size);
      ctx.restore();

      canvas.toBlob((blob) => {
        if (blob) {
          const croppedFile = new File([blob], avatarFile?.name || 'avatar.jpg', { type: 'image/jpeg' });
          setAvatarFile(croppedFile);
          setAvatarPreview(canvas.toDataURL('image/jpeg', 0.92));
          setCropModalOpen(false);
        }
      }, 'image/jpeg', 0.92);
    };
    img.src = avatarPreview;
  };

  const uploadAvatar = async () => {
    if (!avatarFile) return null;
    
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('files', avatarFile);
      
      const { data } = await http.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      return data.files[0]?.url || null;
    } catch (e: any) {
      message.error('Avatar upload failed');
      return null;
    } finally {
      setUploading(false);
    }
  };

  const onUpdate = async (v: any) => {
    try {
      setUploading(true);
      
      // Upload avatar if a new file is selected
      let avatarUrl = avatarPreview;
      if (avatarFile) {
        const uploadedUrl = await uploadAvatar();
        if (uploadedUrl) {
          avatarUrl = uploadedUrl;
        }
      }
      
      await http.post(API.users.updateMe, { ...v, avatarUrl });
      message.success('Profile updated');
      setAvatarFile(null);
      refetch();
    } catch (e: any) {
      message.error(e?.response?.data?.error || 'Update failed');
    } finally {
      setUploading(false);
    }
  };

  const onChangePassword = async (v: any) => {
    try {
      await http.post(API.users.changePassword, v);
      message.success('Password changed');
    } catch (e: any) {
      message.error(e?.response?.data?.error || 'Change password failed');
    }
  };

  const onDelete = async () => {
    try {
      await http.delete(API.users.updateMe.replace('/me','/me'));
      message.success('Account deleted');
      nav('/login', { replace: true });
    } catch (e: any) {
      message.error(e?.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <button
            onClick={() => nav('/app')}
            className="w-10 h-10 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
          >
            <FiArrowLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          </button>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Profile Settings</h1>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Profile Card */}
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-center">
              <div className="relative inline-block mb-4">
                <Avatar
                  size={120}
                  src={avatarPreview || data?.avatarUrl}
                  className="bg-gradient-to-br from-blue-500 to-blue-600 text-white text-2xl font-semibold"
                >
                  {data?.username?.slice(0, 1)?.toUpperCase() || 'U'}
                </Avatar>
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  beforeUpload={handleAvatarChange}
                  disabled={uploading}
                >
                  <button 
                    className="absolute bottom-0 right-0 w-8 h-8 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white rounded-full flex items-center justify-center transition-colors shadow-lg"
                    disabled={uploading}
                  >
                    {uploading ? (
                      <div className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <FiCamera className="w-4 h-4" />
                    )}
                  </button>
                </Upload>
                {(avatarPreview || data?.avatarUrl) && (
                  <Popconfirm
                    title="Delete avatar?"
                    description="Are you sure you want to remove your profile picture?"
                    okText="Delete"
                    cancelText="Cancel"
                    okButtonProps={{ danger: true }}
                    onConfirm={async () => {
                      try {
                        setAvatarFile(null);
                        setAvatarPreview('');
                        await http.post(API.users.updateMe, { avatarUrl: '' });
                        message.success('Avatar removed');
                        refetch();
                      } catch(e: any) {
                        message.error(e?.response?.data?.error || 'Failed to remove avatar');
                      }
                    }}
                  >
                    <button className="absolute top-0 right-0 w-6 h-6 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center transition-colors shadow-lg">
                      ×
                    </button>
                  </Popconfirm>
                )}
              </div>
              {avatarFile && (
                <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <p className="text-sm text-blue-700 dark:text-blue-300 flex items-center gap-2">
                    <FiUpload className="w-4 h-4" />
                    <span className="truncate block max-w-[220px]">New avatar selected: {avatarFile.name}</span>
                  </p>
                  <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                    Click "Save Changes" to upload
                  </p>
                </div>
              )}
              <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-1">
                {data?.username || 'Loading...'}
              </h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm">
                {data?.email || 'No email set'}
              </p>
              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Member since {data?.createdAt ? new Date(data.createdAt).toLocaleDateString() : 'Unknown'}
                </div>
              </div>
            </div>
          </div>

          {/* Settings Forms */}
          <div className="lg:col-span-2 space-y-6">
            {/* Profile Information */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                  <FiUser className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Profile Information</h3>
              </div>
              
              <Form form={form} layout="vertical" onFinish={onUpdate} className="space-y-4">
                <Form.Item name="username" label="Username">
                  <Input 
                    prefix={<FiUser className="w-4 h-4 text-gray-400" />}
                    className="rounded-lg"
                    placeholder="Enter your username"
                  />
                </Form.Item>
                <Form.Item name="email" label="Email">
                  <Input 
                    type="email"
                    prefix={<FiMail className="w-4 h-4 text-gray-400" />}
                    className="rounded-lg"
                    placeholder="Enter your email"
                  />
                </Form.Item>
                <Button 
                  type="primary" 
                  htmlType="submit"
                  loading={uploading}
                  className="bg-blue-500 hover:bg-blue-600 border-blue-500 rounded-lg h-10 flex items-center gap-2"
                >
                  {uploading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {avatarFile ? 'Uploading Avatar...' : 'Saving...'}
                    </>
                  ) : (
                    <>
                      <FiUser className="w-4 h-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </Form>
            </div>

            {/* Change Password */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
                  <FiLock className="w-5 h-5 text-green-600 dark:text-green-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Change Password</h3>
              </div>
              
              <Form layout="vertical" onFinish={onChangePassword} className="space-y-4">
                <Form.Item 
                  name="currentPassword" 
                  label="Current Password" 
                  rules={[{ required: true, message: 'Please enter your current password' }]}
                >
                  <Input.Password 
                    prefix={<FiLock className="w-4 h-4 text-gray-400" />}
                    className="rounded-lg"
                    placeholder="Enter current password"
                  />
                </Form.Item>
                <Form.Item 
                  name="newPassword" 
                  label="New Password" 
                  rules={[
                    { required: true, message: 'Please enter a new password' },
                    { min: 6, message: 'Password must be at least 6 characters' }
                  ]}
                >
                  <Input.Password 
                    prefix={<FiLock className="w-4 h-4 text-gray-400" />}
                    className="rounded-lg"
                    placeholder="Enter new password"
                  />
                </Form.Item>
                <Button 
                  htmlType="submit"
                  className="bg-green-500 hover:bg-green-600 text-white border-green-500 rounded-lg h-10"
                >
                  Update Password
                </Button>
              </Form>
            </div>

            {/* Danger Zone */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-red-200 dark:border-red-800 p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center justify-center">
                  <FiTrash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
                </div>
                <h3 className="text-lg font-semibold text-red-900 dark:text-red-100">Danger Zone</h3>
              </div>
              
              <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-4 mb-4">
                <p className="text-sm text-red-800 dark:text-red-200">
                  Once you delete your account, there is no going back. Please be certain.
                </p>
              </div>
              
              <Popconfirm 
                title="Delete account permanently?" 
                description="This action cannot be undone. All your data will be permanently deleted."
                okButtonProps={{ danger: true, className: "bg-red-500 hover:bg-red-600" }} 
                okText="Delete Forever" 
                cancelText="Cancel"
                onConfirm={onDelete}
              >
                <Button 
                  danger 
                  className="bg-red-500 hover:bg-red-600 border-red-500 rounded-lg h-10"
                  icon={<FiTrash2 className="w-4 h-4" />}
                >
                  Delete Account
                </Button>
              </Popconfirm>
            </div>
          </div>
      </div>
    </div>

    {/* Crop Modal */}
    <Modal
      title="Adjust Avatar"
      open={cropModalOpen}
      onCancel={() => setCropModalOpen(false)}
      footer={[
        <Button key="cancel" onClick={() => setCropModalOpen(false)}>Cancel</Button>,
        <Button key="apply" type="primary" onClick={applyCrop}>Apply</Button>
      ]}
      width={520}
    >
      <div className="space-y-4">
        <div className="flex justify-center">
          <div className="relative w-56 h-56 rounded-full overflow-hidden border-2 border-dashed border-gray-300 bg-gray-50 dark:bg-gray-800">
            {avatarPreview && (
              <img
                src={avatarPreview}
                alt="preview"
                className="absolute inset-0 w-full h-full object-cover select-none"
                style={{ transform: `translate(${cropData.x}px, ${cropData.y}px) scale(${cropData.scale})`, transformOrigin: 'center' }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  dragRef.current = { dragging: true, startX: e.clientX, startY: e.clientY, imgX: cropData.x, imgY: cropData.y } as any;
                }}
                onMouseMove={(e) => {
                  if (!(dragRef.current as any).dragging) return;
                  const dx = e.clientX - (dragRef.current as any).startX;
                  const dy = e.clientY - (dragRef.current as any).startY;
                  setCropData(prev => ({ ...prev, x: (dragRef.current as any).imgX + dx, y: (dragRef.current as any).imgY + dy }));
                }}
                onMouseUp={() => { (dragRef.current as any).dragging = false; }}
                onMouseLeave={() => { (dragRef.current as any).dragging = false; }}
              />
            )}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Zoom</label>
          <Slider min={0.5} max={2} step={0.05} value={cropData.scale} onChange={(scale) => setCropData(prev => ({ ...prev, scale }))} />
        </div>
      </div>
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </Modal>
    </div>
  );
}


