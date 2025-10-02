import { Button, Card, Form, Input, Typography, message } from 'antd';
import { useLoginMutation } from '../features/auth/api';
import { useNavigate, useLocation, Link } from 'react-router-dom';

export default function Login() {
  const nav = useNavigate();
  const loc = useLocation() as any;
  const from = loc.state?.from?.pathname || '/app';
  const login = useLoginMutation();

  const onFinish = async (v: any) => {
    try {
      await login.mutateAsync(v);
      nav(from, { replace: true });
    } catch (e: any) {
      message.error(e?.response?.data?.error || 'Login failed');
    }
  };

  return (
    <div className="min-h-full grid place-items-center p-6">
      <Card title={<Typography.Title level={3} style={{ margin: 0 }}>Login</Typography.Title>} className="w-full max-w-md">
        <Form layout="vertical" onFinish={onFinish}>
          <Form.Item name="username" label="Username" rules={[{ required: true }]}>
            <Input autoFocus />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true }]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={login.isPending}>Login</Button>
        </Form>
        <div className="mt-3">
          <Link to="/register">Create account</Link>
        </div>
      </Card>
    </div>
  );
}
