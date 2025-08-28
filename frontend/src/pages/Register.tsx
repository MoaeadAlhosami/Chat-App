import { Button, Card, Form, Input, Typography, message } from 'antd';
import { useRegisterMutation } from '../features/auth/api';
import { useNavigate, Link } from 'react-router-dom';

export default function Register() {
  const nav = useNavigate();
  const register = useRegisterMutation();

  const onFinish = async (v: any) => {
    try {
      await register.mutateAsync(v);
      nav('/app', { replace: true });
    } catch (e: any) {
      message.error(e?.response?.data?.error || 'Register failed');
    }
  };

  return (
    <div className="min-h-full grid place-items-center p-6">
      <Card title={<Typography.Title level={3} style={{ margin: 0 }}>Register</Typography.Title>} className="w-full max-w-md">
        <Form layout="vertical" onFinish={onFinish}>
          <Form.Item
            name="username"
            label="Username"
            rules={[
              { required: true, message: 'Username is required' },
              { min: 3, max: 24, message: 'Must be 3-24 characters' },
              { pattern: /^[a-zA-Z0-9_]+$/, message: 'Only letters, numbers and underscore' }
            ]}
          >
            <Input autoFocus />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true, min:6 }]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={register.isPending}>Create account</Button>
        </Form>
        <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
          Username can contain letters, numbers, and underscore only (3–24).
        </Typography.Paragraph>
        <div className="mt-3">
          <Link to="/login">Have an account? Login</Link>
        </div>
      </Card>
    </div>
  );
}
